"""Read-only inspection helpers for Visual Paradigm .vpp project databases."""

from __future__ import annotations

import argparse
import re
import sqlite3
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("project", type=Path)
    parser.add_argument("--dump-name")
    parser.add_argument("--dump-type")
    parser.add_argument("--schema-summary", action="store_true")
    parser.add_argument("--dump-diagram-model")
    args = parser.parse_args()

    connection = sqlite3.connect(f"file:{args.project}?mode=ro", uri=True)
    cursor = connection.cursor()

    if args.dump_diagram_model:
        rows = cursor.execute(
            "SELECT ID, SHAPE_TYPE, DEFINITION FROM DIAGRAM_ELEMENT WHERE MODEL_ELEMENT_ID = ?",
            (args.dump_diagram_model,),
        ).fetchall()
        for element_id, shape_type, definition in rows:
            print(f"--- {element_id}\t{shape_type or ''} ---")
            if isinstance(definition, bytes):
                print(definition.decode("utf-8", errors="replace"))
            else:
                print(definition)
        return

    if args.schema_summary:
        class_rows = cursor.execute(
            "SELECT ID, NAME, DEFINITION FROM MODEL_ELEMENT WHERE MODEL_TYPE = 'Class'"
        ).fetchall()
        names_by_id = {element_id: name for element_id, name, _ in class_rows}
        attribute_pattern = re.compile(r'\{[^:{}]+:"([^"]*)":Attribute\s*\{')

        print("CLASSES")
        for _, name, definition in sorted(class_rows, key=lambda row: row[1]):
            text = definition.decode("utf-8", errors="replace") if isinstance(definition, bytes) else definition
            attributes = attribute_pattern.findall(text or "")
            print(f"{name}: {', '.join(attributes)}")

        print("\nASSOCIATIONS")
        association_rows = cursor.execute(
            "SELECT ID, DEFINITION FROM MODEL_ELEMENT WHERE MODEL_TYPE = 'Association'"
        ).fetchall()
        for association_id, definition in association_rows:
            text = definition.decode("utf-8", errors="replace") if isinstance(definition, bytes) else definition
            endpoints = re.findall(r"(?m)^\s*type=<([^>]+)>;", text or "")
            if len(endpoints) == 2:
                print(
                    f"{names_by_id.get(endpoints[0], endpoints[0])} -> "
                    f"{names_by_id.get(endpoints[1], endpoints[1])} ({association_id})"
                )

        print("\nGENERALIZATIONS")
        generalization_rows = cursor.execute(
            "SELECT ID, DEFINITION FROM MODEL_ELEMENT WHERE MODEL_TYPE = 'Generalization'"
        ).fetchall()
        for generalization_id, definition in generalization_rows:
            text = definition.decode("utf-8", errors="replace") if isinstance(definition, bytes) else definition
            references = re.findall(r"=<([^>]+)>;", text or "")
            resolved = [names_by_id.get(reference, reference) for reference in references]
            print(f"{generalization_id}: {', '.join(resolved)}")
        return

    if args.dump_name:
        rows = cursor.execute(
            "SELECT MODEL_TYPE, NAME, DEFINITION FROM MODEL_ELEMENT WHERE NAME = ?",
            (args.dump_name,),
        ).fetchall()
        for model_type, name, definition in rows:
            print(f"{model_type}\t{name}")
            if isinstance(definition, bytes):
                print(definition.decode("utf-8", errors="replace"))
            else:
                print(definition)
        return

    if args.dump_type:
        rows = cursor.execute(
            """
            SELECT ID, NAME, DEFINITION
            FROM MODEL_ELEMENT
            WHERE MODEL_TYPE = ?
            ORDER BY NAME, ID
            """,
            (args.dump_type,),
        ).fetchall()
        for element_id, name, definition in rows:
            print(f"--- {element_id}\t{name or ''} ---")
            if isinstance(definition, bytes):
                print(definition.decode("utf-8", errors="replace"))
            else:
                print(definition)
        return

    print("DIAGRAMS")
    for row in cursor.execute(
        "SELECT DIAGRAM_TYPE, NAME FROM DIAGRAM ORDER BY DIAGRAM_TYPE, NAME"
    ):
        print("\t".join("" if value is None else str(value) for value in row))

    print("\nMODEL TYPES")
    for row in cursor.execute(
        """
        SELECT MODEL_TYPE, COUNT(*)
        FROM MODEL_ELEMENT
        GROUP BY MODEL_TYPE
        ORDER BY COUNT(*) DESC, MODEL_TYPE
        """
    ):
        print("\t".join(str(value) for value in row))

    print("\nNAMED ELEMENTS")
    for row in cursor.execute(
        """
        SELECT MODEL_TYPE, NAME, ID, PARENT_ID, length(DEFINITION)
        FROM MODEL_ELEMENT
        WHERE NAME IS NOT NULL AND trim(NAME) <> ''
        ORDER BY MODEL_TYPE, NAME
        """
    ):
        print("\t".join("" if value is None else str(value) for value in row))


if __name__ == "__main__":
    main()
