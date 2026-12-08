from uuid import UUID

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from .contracts import AgentError


class Store:
    def __init__(self, backend: str = "pgvector") -> None:
        if backend not in {"pgvector", "pgarray"}:
            raise ValueError("AI_VECTOR_BACKEND must be pgvector or pgarray")
        self.backend = backend
        self.pool = AsyncConnectionPool(
            min_size=1, max_size=5, open=False, timeout=5, kwargs={"row_factory": dict_row}
        )

    async def initialize(self) -> None:
        await self.pool.open(wait=True, timeout=12)
        async with self.pool.connection() as conn:
            if self.backend == "pgvector":
                await conn.execute("CREATE EXTENSION IF NOT EXISTS vector")
            vector_type = "vector" if self.backend == "pgvector" else "double precision[]"
            await conn.execute(f"""
                CREATE TABLE IF NOT EXISTS knowledge_embeddings (
                    revision text NOT NULL,
                    document_id text NOT NULL,
                    embedding {vector_type} NOT NULL,
                    PRIMARY KEY (revision, document_id)
                )
                """)
            await conn.execute("""
                CREATE TABLE IF NOT EXISTS delivery_previews (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    business_id uuid NOT NULL,
                    actor_id uuid NOT NULL,
                    session_hash text NOT NULL,
                    order_id uuid NOT NULL,
                    delivery_id uuid NOT NULL,
                    employee_id uuid NOT NULL,
                    expected_version text NOT NULL,
                    expires_at timestamptz NOT NULL DEFAULT clock_timestamp() + interval '5 minutes',
                    state text NOT NULL DEFAULT 'pending'
                      CHECK (state IN ('pending', 'dispatching', 'confirmed', 'rejected', 'uncertain'))
                )
                """)
            await conn.execute("""
                CREATE UNIQUE INDEX IF NOT EXISTS delivery_previews_execution
                ON delivery_previews (business_id, delivery_id, expected_version)
                WHERE state IN ('dispatching', 'confirmed', 'uncertain')
                """)

    async def healthy(self) -> None:
        async with self.pool.connection() as conn:
            await conn.execute("SELECT 1")

    async def indexed_ids(self, revision: str) -> set[str]:
        async with self.pool.connection() as conn:
            rows = await (await conn.execute(
                "SELECT document_id FROM knowledge_embeddings WHERE revision=%s", (revision,)
            )).fetchall()
        return {row["document_id"] for row in rows}

    async def index(self, revision: str, documents: list[tuple[str, str]]) -> None:
        value = "%s::vector" if self.backend == "pgvector" else (
            "ARRAY(SELECT jsonb_array_elements_text(%s::jsonb)::double precision)"
        )
        async with self.pool.connection() as conn, conn.cursor() as cursor:
            await cursor.executemany(f"""
                INSERT INTO knowledge_embeddings (revision, document_id, embedding)
                VALUES (%s, %s, {value}) ON CONFLICT DO NOTHING
                """, [(revision, doc_id, vector) for doc_id, vector in documents])

    async def nearest(self, revision: str, ids: list[str], vector: str):
        if self.backend == "pgarray":
            query = """
                WITH q AS (
                    SELECT ARRAY(SELECT jsonb_array_elements_text(%s::jsonb)::double precision) AS v
                )
                SELECT document_id, (
                    SELECT sum(a*b) / NULLIF(sqrt(sum(a*a) * sum(b*b)), 0)
                    FROM unnest(embedding, q.v) AS x(a, b)
                ) AS similarity
                FROM knowledge_embeddings CROSS JOIN q
                WHERE revision=%s AND document_id=ANY(%s)
                  AND cardinality(embedding)=cardinality(q.v)
                ORDER BY similarity DESC NULLS LAST, document_id LIMIT 1
            """
            params = (vector, revision, ids)
        else:
            query = """
                SELECT document_id, 1 - (embedding <=> %s::vector) AS similarity
                FROM knowledge_embeddings
                WHERE revision=%s AND document_id=ANY(%s)
                  AND vector_dims(embedding)=vector_dims(%s::vector)
                ORDER BY similarity DESC NULLS LAST, document_id LIMIT 1
            """
            params = (vector, revision, ids, vector)
        async with self.pool.connection() as conn:
            result = await conn.execute(query, params)
            return await result.fetchone()

    async def preview(self, owner: tuple[str, str, str], order_id, delivery_id, employee_id, version):
        async with self.pool.connection() as conn:
            result = await conn.execute("""
                INSERT INTO delivery_previews
                    (business_id, actor_id, session_hash, order_id, delivery_id, employee_id, expected_version)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                RETURNING id, expires_at
                """, (*owner, order_id, delivery_id, employee_id, version))
            return await result.fetchone()

    async def claim(self, proposal_id: UUID, owner: tuple[str, str, str]) -> dict:
        try:
            async with self.pool.connection() as conn:
                cursor = await conn.execute("""
                    SELECT *, expires_at <= clock_timestamp() AS expired
                    FROM delivery_previews
                    WHERE id=%s AND business_id=%s AND actor_id=%s AND session_hash=%s
                    FOR UPDATE
                    """, (proposal_id, *owner))
                row = await cursor.fetchone()
                if row is None:
                    raise AgentError(404, "PREVIEW_NOT_FOUND", "Không tìm thấy bản xem trước của phiên này.")
                if row["state"] == "confirmed":
                    return row
                if row["state"] != "pending":
                    raise AgentError(409, "PREVIEW_USED", "Lượt xác nhận đã được gửi. Kiểm tra đơn trên iKiot.")
                if row["expired"]:
                    raise AgentError(409, "PREVIEW_EXPIRED", "Bản xem trước đã hết hạn. Hãy tạo lại.")
                await conn.execute(
                    "UPDATE delivery_previews SET state='dispatching' WHERE id=%s",
                    (proposal_id,),
                )
                return row
        except psycopg.errors.UniqueViolation as exc:
            raise AgentError(
                409, "DELIVERY_ALREADY_DISPATCHED", "Một yêu cầu khác đã xử lý lần giao này."
            ) from exc

    async def finish(self, proposal_id: UUID, state: str) -> None:
        async with self.pool.connection() as conn:
            await conn.execute("""
                UPDATE delivery_previews SET state=%s WHERE id=%s AND state='dispatching'
                """, (state, proposal_id))
