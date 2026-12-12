from collections.abc import Sequence
from uuid import UUID

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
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
            # Superseded by knowledge_chunks. Kept so a rollback to the previous image still works.
            await conn.execute(f"""
                CREATE TABLE IF NOT EXISTS knowledge_embeddings (
                    revision text NOT NULL,
                    document_id text NOT NULL,
                    embedding {vector_type} NOT NULL,
                    PRIMARY KEY (revision, document_id)
                )
                """)
            await conn.execute(f"""
                CREATE TABLE IF NOT EXISTS knowledge_chunks (
                    chunk_id text PRIMARY KEY,
                    doc_id text NOT NULL,
                    position integer NOT NULL,
                    title text NOT NULL,
                    heading text NOT NULL,
                    href text NOT NULL,
                    permissions text[] NOT NULL,
                    body text NOT NULL,
                    search text NOT NULL,
                    search_tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', search)) STORED,
                    content_hash text NOT NULL,
                    embedding_model text,
                    embedding {vector_type},
                    updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
                )
                """)
            await conn.execute("""
                CREATE INDEX IF NOT EXISTS knowledge_chunks_search
                ON knowledge_chunks USING gin (search_tsv)
                """)
            await conn.execute("""
                ALTER TABLE knowledge_chunks
                    ADD COLUMN IF NOT EXISTS strategy text NOT NULL DEFAULT 'heading',
                    ADD COLUMN IF NOT EXISTS context text NOT NULL DEFAULT '',
                    ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'guide'
                """)
            # One row per chunk and embedding model, so several models can be compared side by side.
            await conn.execute(f"""
                CREATE TABLE IF NOT EXISTS chunk_embeddings (
                    chunk_id text NOT NULL REFERENCES knowledge_chunks (chunk_id) ON DELETE CASCADE,
                    model text NOT NULL,
                    embedding {vector_type} NOT NULL,
                    PRIMARY KEY (chunk_id, model)
                )
                """)
            await conn.execute("""
                CREATE TABLE IF NOT EXISTS assistant_conversations (
                    id uuid PRIMARY KEY,
                    business_id uuid NOT NULL,
                    actor_id uuid NOT NULL,
                    turns jsonb NOT NULL DEFAULT '[]',
                    updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
                )
                """)
            await conn.execute("""
                CREATE TABLE IF NOT EXISTS assistant_interactions (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
                    business_id uuid,
                    actor_id uuid,
                    route text NOT NULL,
                    tool text,
                    status text NOT NULL,
                    error_code text,
                    latency_ms integer NOT NULL,
                    question text NOT NULL,
                    sources text[] NOT NULL DEFAULT '{}',
                    rating smallint CHECK (rating IN (-1, 1)),
                    feedback text,
                    feedback_at timestamptz
                )
                """)
            await conn.execute("""
                ALTER TABLE assistant_interactions
                    ADD COLUMN IF NOT EXISTS conversation_id uuid,
                    ADD COLUMN IF NOT EXISTS tokens_in integer NOT NULL DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS tokens_out integer NOT NULL DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS cost_usd numeric(12, 6) NOT NULL DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS trace jsonb
                """)
            await conn.execute("""
                CREATE INDEX IF NOT EXISTS assistant_interactions_recent
                ON assistant_interactions (business_id, created_at DESC)
                """)
            await conn.execute("""
                CREATE TABLE IF NOT EXISTS assistant_answer_cache (
                    key text PRIMARY KEY,
                    business_id uuid NOT NULL,
                    answer jsonb NOT NULL,
                    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
                    hits integer NOT NULL DEFAULT 0,
                    last_hit_at timestamptz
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

    async def sync_chunks(self, chunks: Sequence) -> int:
        """Make knowledge_chunks match the corpus. Returns how many sections changed."""
        async with self.pool.connection() as conn, conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock(hashtext('ikiot_knowledge_sync'))")
            rows = await (await conn.execute(
                "SELECT chunk_id, content_hash FROM knowledge_chunks"
            )).fetchall()
            existing = {row["chunk_id"]: row["content_hash"] for row in rows}
            wanted = {chunk.id for chunk in chunks}
            stale = [chunk_id for chunk_id in existing if chunk_id not in wanted]
            if stale:
                await conn.execute("DELETE FROM knowledge_chunks WHERE chunk_id = ANY(%s)", (stale,))
            changed = [chunk for chunk in chunks if existing.get(chunk.id) != chunk.hash]
            if changed:
                await conn.execute(
                    "DELETE FROM chunk_embeddings WHERE chunk_id = ANY(%s)", ([c.id for c in changed],),
                )
            async with conn.cursor() as cursor:
                await cursor.executemany("""
                    INSERT INTO knowledge_chunks (chunk_id, doc_id, position, title, heading, href,
                        permissions, body, search, content_hash, strategy, context)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (chunk_id) DO UPDATE SET
                        doc_id = EXCLUDED.doc_id, position = EXCLUDED.position,
                        title = EXCLUDED.title, heading = EXCLUDED.heading, href = EXCLUDED.href,
                        permissions = EXCLUDED.permissions, body = EXCLUDED.body,
                        search = EXCLUDED.search, content_hash = EXCLUDED.content_hash,
                        strategy = EXCLUDED.strategy, context = EXCLUDED.context,
                        embedding = NULL, embedding_model = NULL, updated_at = clock_timestamp()
                    """, [
                        (c.id, c.doc_id, c.position, c.title, c.heading, c.href, list(c.permissions),
                         c.body, c.search, c.hash, c.strategy, c.context) for c in changed
                    ])
                # The source label is metadata: changing it must not throw away embeddings.
                await cursor.executemany(
                    "UPDATE knowledge_chunks SET source = %s WHERE chunk_id = %s AND source IS DISTINCT FROM %s",
                    [(c.source, c.id, c.source) for c in chunks],
                )
            return len(changed) + len(stale)

    async def missing_embeddings(self, model: str) -> list[str]:
        async with self.pool.connection() as conn:
            rows = await (await conn.execute("""
                SELECT c.chunk_id FROM knowledge_chunks c
                WHERE NOT EXISTS (
                    SELECT 1 FROM chunk_embeddings e WHERE e.chunk_id = c.chunk_id AND e.model = %s
                )
                ORDER BY c.chunk_id
                """, (model,))).fetchall()
        return [row["chunk_id"] for row in rows]

    async def set_embeddings(self, model: str, vectors: list[tuple[str, str]]) -> None:
        value = "%s::vector" if self.backend == "pgvector" else (
            "ARRAY(SELECT jsonb_array_elements_text(%s::jsonb)::double precision)"
        )
        async with self.pool.connection() as conn, conn.cursor() as cursor:
            await cursor.executemany(f"""
                INSERT INTO chunk_embeddings (chunk_id, model, embedding) VALUES (%s, %s, {value})
                ON CONFLICT (chunk_id, model) DO UPDATE SET embedding = EXCLUDED.embedding
                """, [(chunk_id, model, vector) for chunk_id, vector in vectors])

    columns = ("c.chunk_id, c.doc_id, c.position, c.title, c.heading, c.href, c.body, c.search, c.context, "
               "c.source")

    async def keyword_chunks(
        self, query: str, permissions: list[str], limit: int = 8, strategy: str = "heading",
        sources: list[str] | None = None,
    ) -> list[dict]:
        if not query:
            return []
        async with self.pool.connection() as conn:
            result = await conn.execute(f"""
                SELECT {self.columns}, ts_rank_cd(c.search_tsv, q, 1) AS score
                FROM knowledge_chunks c, to_tsquery('simple', %s) AS q
                WHERE c.search_tsv @@ q AND c.permissions <@ %s::text[] AND c.strategy = %s
                  AND (%s::text[] IS NULL OR c.source = ANY(%s::text[]))
                ORDER BY score DESC, c.chunk_id
                LIMIT %s
                """, (query, permissions, strategy, sources, sources, limit))
            return await result.fetchall()

    async def vector_chunks(
        self, vector: str, model: str, permissions: list[str], limit: int = 8,
        strategy: str = "heading", sources: list[str] | None = None,
    ) -> list[dict]:
        if self.backend == "pgarray":
            query = f"""
                WITH q AS (
                    SELECT ARRAY(SELECT jsonb_array_elements_text(%s::jsonb)::double precision) AS v
                )
                SELECT {self.columns}, (
                    SELECT sum(a*b) / NULLIF(sqrt(sum(a*a) * sum(b*b)), 0)
                    FROM unnest(e.embedding, q.v) AS x(a, b)
                ) AS similarity
                FROM knowledge_chunks c JOIN chunk_embeddings e USING (chunk_id) CROSS JOIN q
                WHERE e.model = %s AND c.permissions <@ %s::text[] AND c.strategy = %s
                  AND (%s::text[] IS NULL OR c.source = ANY(%s::text[]))
                  AND cardinality(e.embedding) = cardinality(q.v)
                ORDER BY similarity DESC NULLS LAST, c.chunk_id LIMIT %s
            """
            params = (vector, model, permissions, strategy, sources, sources, limit)
        else:
            query = f"""
                SELECT {self.columns}, 1 - (e.embedding <=> %s::vector) AS similarity
                FROM knowledge_chunks c JOIN chunk_embeddings e USING (chunk_id)
                WHERE e.model = %s AND c.permissions <@ %s::text[] AND c.strategy = %s
                  AND (%s::text[] IS NULL OR c.source = ANY(%s::text[]))
                  AND vector_dims(e.embedding) = vector_dims(%s::vector)
                ORDER BY similarity DESC NULLS LAST, c.chunk_id LIMIT %s
            """
            params = (vector, model, permissions, strategy, sources, sources, vector, limit)
        async with self.pool.connection() as conn:
            result = await conn.execute(query, params)
            return await result.fetchall()

    async def load_conversation(self, conversation_id: UUID, business_id: str, actor_id: str) -> list[dict]:
        async with self.pool.connection() as conn:
            row = await (await conn.execute("""
                SELECT turns FROM assistant_conversations
                WHERE id = %s AND business_id = %s AND actor_id = %s
                """, (conversation_id, business_id, actor_id))).fetchone()
        return list(row["turns"]) if row else []

    async def append_turn(
        self, conversation_id: UUID, business_id: str, actor_id: str, turn: dict, keep: int = 12,
    ) -> None:
        """Keep the last ``keep`` turns. Another user's conversation id is never overwritten."""
        async with self.pool.connection() as conn:
            await conn.execute("""
                INSERT INTO assistant_conversations (id, business_id, actor_id, turns)
                VALUES (%s, %s, %s, jsonb_build_array(%s::jsonb))
                ON CONFLICT (id) DO UPDATE SET
                    turns = (
                        SELECT COALESCE(jsonb_agg(value ORDER BY ordinality), '[]'::jsonb) FROM (
                            SELECT value, ordinality FROM jsonb_array_elements(
                                assistant_conversations.turns || EXCLUDED.turns
                            ) WITH ORDINALITY
                            ORDER BY ordinality DESC LIMIT %s
                        ) recent
                    ),
                    updated_at = clock_timestamp()
                WHERE assistant_conversations.business_id = EXCLUDED.business_id
                  AND assistant_conversations.actor_id = EXCLUDED.actor_id
                """, (conversation_id, business_id, actor_id, Jsonb(turn), keep))

    async def record_interaction(self, row: dict) -> UUID:
        row = {"conversation_id": None, "tokens_in": 0, "tokens_out": 0, "cost_usd": 0, **row}
        row["trace"] = Jsonb(row["trace"]) if row.get("trace") is not None else None
        async with self.pool.connection() as conn:
            result = await conn.execute("""
                INSERT INTO assistant_interactions
                    (business_id, actor_id, route, tool, status, error_code, latency_ms, question, sources,
                     conversation_id, tokens_in, tokens_out, cost_usd, trace)
                VALUES (%(business_id)s, %(actor_id)s, %(route)s, %(tool)s, %(status)s,
                        %(error_code)s, %(latency_ms)s, %(question)s, %(sources)s,
                        %(conversation_id)s, %(tokens_in)s, %(tokens_out)s, %(cost_usd)s, %(trace)s)
                RETURNING id
                """, row)
            return (await result.fetchone())["id"]

    async def cached_answer(self, key: str, business_id: str, days: int):
        """(answer, created_at) for a fresh cached answer, counting the hit; None otherwise."""
        async with self.pool.connection() as conn:
            row = await (await conn.execute("""
                UPDATE assistant_answer_cache SET hits = hits + 1, last_hit_at = clock_timestamp()
                WHERE key = %s AND business_id = %s
                  AND created_at > clock_timestamp() - make_interval(days => %s)
                RETURNING answer, created_at
                """, (key, business_id, days))).fetchone()
        return (row["answer"], row["created_at"]) if row else None

    async def cache_answer(self, key: str, business_id: str, answer: dict) -> None:
        async with self.pool.connection() as conn:
            await conn.execute("""
                INSERT INTO assistant_answer_cache (key, business_id, answer) VALUES (%s, %s, %s)
                ON CONFLICT (key) DO UPDATE SET answer = EXCLUDED.answer, created_at = clock_timestamp(),
                    hits = 0, last_hit_at = NULL
                WHERE assistant_answer_cache.business_id = EXCLUDED.business_id
                """, (key, business_id, Jsonb(answer)))

    async def forget_cached(self, interaction_id: UUID, business_id: str) -> None:
        """A disliked answer is not served again, whether it was computed or came from the cache."""
        async with self.pool.connection() as conn:
            await conn.execute("""
                DELETE FROM assistant_answer_cache WHERE business_id = %s AND key = (
                    SELECT trace->>'cache_key' FROM assistant_interactions WHERE id = %s AND business_id = %s
                )
                """, (business_id, interaction_id, business_id))

    async def save_feedback(
        self, interaction_id: UUID, business_id: str, actor_id: str, rating: int, comment: str | None,
    ) -> bool:
        async with self.pool.connection() as conn:
            result = await conn.execute("""
                UPDATE assistant_interactions
                SET rating = %s, feedback = %s, feedback_at = clock_timestamp()
                WHERE id = %s AND business_id = %s AND actor_id = %s
                  AND created_at > clock_timestamp() - interval '7 days'
                """, (rating, comment, interaction_id, business_id, actor_id))
            return result.rowcount == 1

    async def prune_interactions(self, days: int) -> None:
        async with self.pool.connection() as conn:
            await conn.execute(
                "DELETE FROM assistant_interactions WHERE created_at < clock_timestamp() - make_interval(days => %s)",
                (days,),
            )
            await conn.execute(
                "DELETE FROM assistant_conversations WHERE updated_at < clock_timestamp() - make_interval(days => %s)",
                (days,),
            )
            await conn.execute(
                "DELETE FROM assistant_answer_cache WHERE created_at < clock_timestamp() - make_interval(days => %s)",
                (min(days, 30),),
            )

    async def interaction_report(self, days: int) -> dict:
        async with self.pool.connection() as conn:
            totals = await (await conn.execute("""
                SELECT route, status, count(*) AS n, round(avg(latency_ms)) AS avg_ms,
                       percentile_disc(0.95) WITHIN GROUP (ORDER BY latency_ms) AS p95_ms,
                       round(sum(cost_usd), 4) AS cost_usd, round(avg(tokens_in + tokens_out)) AS avg_tokens,
                       count(*) FILTER (WHERE rating = 1) AS up,
                       count(*) FILTER (WHERE rating = -1) AS down
                FROM assistant_interactions
                WHERE created_at > clock_timestamp() - make_interval(days => %s)
                GROUP BY route, status ORDER BY n DESC
                """, (days,))).fetchall()
            unanswered = await (await conn.execute("""
                SELECT question, count(*) AS n FROM assistant_interactions
                WHERE created_at > clock_timestamp() - make_interval(days => %s)
                  AND (status <> 'answered' OR rating = -1)
                GROUP BY question ORDER BY n DESC, question LIMIT 30
                """, (days,))).fetchall()
            cache = await (await conn.execute("""
                SELECT count(*) AS answers, COALESCE(sum(hits), 0) AS hits
                FROM assistant_answer_cache
                WHERE created_at > clock_timestamp() - make_interval(days => %s)
                """, (days,))).fetchone()
        return {"routes": totals, "unanswered": unanswered, "answer_cache": cache}

    async def mined_questions(self, days: int, limit: int = 500) -> list[dict]:
        """Real questions worth adding to the evaluation set: disliked, unanswered, or liked
        (a liked answer's sources are a good first guess at the right guide)."""
        async with self.pool.connection() as conn:
            result = await conn.execute("""
                SELECT question, count(*) AS asked,
                       count(*) FILTER (WHERE rating = -1) AS down,
                       count(*) FILTER (WHERE rating = 1) AS up,
                       count(*) FILTER (WHERE status <> 'answered') AS unanswered,
                       array_agg(DISTINCT route) AS routes,
                       array_remove(array_agg(DISTINCT feedback), NULL) AS comments,
                       (array_agg(to_jsonb(sources) ORDER BY rating DESC NULLS LAST, created_at DESC))[1] AS sources
                FROM assistant_interactions
                WHERE created_at > clock_timestamp() - make_interval(days => %s)
                  AND (rating IS NOT NULL OR status <> 'answered')
                GROUP BY question
                ORDER BY count(*) FILTER (WHERE rating = -1) DESC,
                         count(*) FILTER (WHERE status <> 'answered') DESC, count(*) DESC
                LIMIT %s
                """, (days, limit))
            return await result.fetchall()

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
