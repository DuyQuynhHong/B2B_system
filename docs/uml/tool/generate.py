"""Generate a UML class model of the iKiot domain from the Prisma schema.

Outputs:
  ikiot-domain.xmi   UML 2.1 XMI for Visual Paradigm (File > Import > XMI)
  ikiot-domain.puml  PlantUML of the same model
  previews/*.svg     one diagram per subsystem, rendered with Graphviz
"""

import html
import re
import subprocess
import sys
from pathlib import Path

from packages import composition, packages
from prisma_parse import parse, relations

schema = Path(sys.argv[1]).read_text(encoding="utf-8")
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
models, enums = parse(schema)
rels, _ = relations(models)
tables = dict(re.findall(r"^model\s+(\w+)\s*\{.*?@@map\(\"([^\"]+)\"\)", schema, re.S | re.M))
package_of = {name: pkg for pkg, names in packages.items() for name in names}

primitive = {"String": "String", "Int": "Integer", "BigInt": "Long", "Float": "Float", "Decimal": "Decimal",
             "Boolean": "Boolean", "DateTime": "DateTime", "Json": "Json", "Bytes": "Bytes"}


def attr_type(f) -> str:
    if f.type == "String" and "@db.Uuid" in f.attrs:
        return "UUID"
    return primitive.get(f.type, f.type)


def attributes(model):
    fk = {name for f in model.fields for name in f.fk_fields}
    result = [f for f in model.fields if f.type not in models and f.name not in fk]
    return sorted(result, key=lambda f: (0 if "@id" in f.attrs else 1))


def multiplicity(optional: bool, many: bool) -> tuple[str, str]:
    return ("0", "*") if many else (("0", "1") if optional else ("1", "1"))


composite_ids = {name: [k.strip() for k in keys.split(",")] for name, keys in
                 re.findall(r"^model\s+(\w+)\s*\{.*?@@id\(\[([^\]]*)\]\)", schema, re.S | re.M)}


def key_fields(model) -> set:
    return set(composite_ids.get(model.name) or [f.name for f in model.fields if "@id" in f.attrs])


def generated(name: str) -> bool:
    """Prisma introspection names such as stock_transfers_business_id_source_warehouse_idTowarehouses."""
    return "_" in name or len(name) > 30


associations = []
for owner, f, target, back in rels:
    named = f.relation_name is not None
    target_role, owner_role, assoc_name = f.name, back.name, f.relation_name or ""
    if named and (generated(f.relation_name) or generated(f.name)):
        key = next((k for k in f.fk_fields if k != "businessId"), f.fk_fields[-1])
        target_role = key[:-2] if key.endswith("Id") else key
        owner_role = f"{owner.name[0].lower()}{owner.name[1:]}sAs{target_role[0].upper()}{target_role[1:]}"
        assoc_name = ""
    associations.append({
        "owner": owner.name, "target": target.name, "name": assoc_name,
        # end typed by the target class, seen from the owner (the side holding the foreign key)
        "target_end": (target_role if named else "", multiplicity(f.optional, False)),
        # end typed by the owner class, seen from the target
        # A foreign key that is also the whole primary key allows at most one row per target.
        "owner_end": (owner_role if named else "",
                      ("0", "1") if set(f.fk_fields) == key_fields(owner) else multiplicity(back.optional, back.list)),
        "composite": (owner.name, target.name) in composition,
        # Every tenant-scoped table points at Business; one-to-one extensions (settings) are not hidden.
        "tenant": target.name == "Business" and back.list and set(f.fk_fields) != key_fields(owner),
    })

# ---------------------------------------------------------------- XMI
types = sorted({attr_type(f) for m in models.values() for f in attributes(m) if f.type not in enums})
ids = {}


def xid(kind: str, name: str) -> str:
    key = f"{kind}_{name}"
    ids.setdefault(key, re.sub(r"[^A-Za-z0-9_]", "_", key))
    return ids[key]


def esc(text: str) -> str:
    return html.escape(text, quote=True)


def mult_xml(lower: str, upper: str, indent: str) -> str:
    return (f'{indent}<lowerValue xmi:type="uml:LiteralInteger" xmi:id="{{id}}_l" value="{lower}"/>\n'
            f'{indent}<upperValue xmi:type="uml:LiteralUnlimitedNatural" xmi:id="{{id}}_u" value="{upper}"/>\n')


lines = ['<?xml version="1.0" encoding="UTF-8"?>',
         '<xmi:XMI xmi:version="2.1" xmlns:xmi="http://schema.omg.org/spec/XMI/2.1" '
         'xmlns:uml="http://schema.omg.org/spec/UML/2.1">',
         '  <uml:Model xmi:type="uml:Model" xmi:id="iKiotDomain" name="iKiot - Mô hình miền">',
         '    <ownedComment xmi:type="uml:Comment" xmi:id="iKiotDomain_note" body="'
         + esc("Sinh tự động từ backend/prisma/schema.prisma. Hệ thống đa doanh nghiệp: mọi lớp (trừ "
               "SubscriptionPlan và Permission) thuộc đúng một Business qua khóa business_id. Thuộc tính "
               "khóa ngoại được thể hiện bằng liên kết, không lặp lại trong danh sách thuộc tính.") + '"/>',
         '    <packagedElement xmi:type="uml:Package" xmi:id="pkg_types" name="00 Kiểu dữ liệu">']
for t in types:
    lines.append(f'      <packagedElement xmi:type="uml:PrimitiveType" xmi:id="{xid("T", t)}" name="{t}"/>')
lines.append('    </packagedElement>')
lines.append('    <packagedElement xmi:type="uml:Package" xmi:id="pkg_enums" name="11 Kiểu liệt kê">')
for name, literals in enums.items():
    lines.append(f'      <packagedElement xmi:type="uml:Enumeration" xmi:id="{xid("E", name)}" name="{name}">')
    for lit in literals:
        lines.append(f'        <ownedLiteral xmi:type="uml:EnumerationLiteral" xmi:id="{xid("L", name + "_" + lit)}" '
                     f'name="{lit}"/>')
    lines.append('      </packagedElement>')
lines.append('    </packagedElement>')

for number, (pkg, names) in enumerate(packages.items(), start=1):
    lines.append(f'    <packagedElement xmi:type="uml:Package" xmi:id="pkg_{number:02d}" name="{esc(pkg)}">')
    for name in names:
        model = models[name]
        cid = xid("C", name)
        lines.append(f'      <packagedElement xmi:type="uml:Class" xmi:id="{cid}" name="{name}">')
        if name in tables:
            lines.append(f'        <ownedComment xmi:type="uml:Comment" xmi:id="{cid}_doc" '
                         f'body="{esc("Bảng: " + tables[name])}"><annotatedElement xmi:idref="{cid}"/></ownedComment>')
        for f in attributes(model):
            pid = xid("P", f"{name}_{f.name}")
            tref = xid("E", f.type) if f.type in enums else xid("T", attr_type(f))
            lower, upper = ("0", "*") if f.list else (("0", "1") if f.optional else ("1", "1"))
            lines.append(f'        <ownedAttribute xmi:type="uml:Property" xmi:id="{pid}" name="{f.name}" '
                         f'visibility="private" type="{tref}">')
            lines.append(mult_xml(lower, upper, "          ").replace("{id}", pid).rstrip("\n"))
            lines.append('        </ownedAttribute>')
        lines.append('      </packagedElement>')
    for i, a in enumerate(associations):
        if package_of[a["owner"]] != pkg:
            continue
        aid = f"A_{i:03d}"
        e_target, e_owner = f"{aid}_t", f"{aid}_o"
        lines.append(f'      <packagedElement xmi:type="uml:Association" xmi:id="{aid}" name="{esc(a["name"])}" '
                     f'memberEnd="{e_target} {e_owner}">')
        # Composite: the whole (target) owns the parts, so the end typed by the part carries aggregation.
        for eid, (role, (lo, up)), typ, agg in (
            (e_target, a["target_end"], a["target"], ""),
            (e_owner, a["owner_end"], a["owner"], ' aggregation="composite"' if a["composite"] else ""),
        ):
            lines.append(f'        <ownedEnd xmi:type="uml:Property" xmi:id="{eid}" name="{esc(role)}" '
                         f'type="{xid("C", typ)}" association="{aid}"{agg}>')
            lines.append(mult_xml(lo, up, "          ").replace("{id}", eid).rstrip("\n"))
            lines.append('        </ownedEnd>')
        lines.append('      </packagedElement>')
    lines.append('    </packagedElement>')
lines += ['  </uml:Model>', '</xmi:XMI>', '']
(out / "ikiot-domain.xmi").write_text("\n".join(lines), encoding="utf-8")

# ---------------------------------------------------------------- PlantUML


def mult_text(m):
    lo, up = m
    return "1" if (lo, up) == ("1", "1") else ("0..1" if up == "1" else "*")


puml = ["@startuml ikiot-domain", "' Sinh tự động từ backend/prisma/schema.prisma",
        "skinparam classAttributeIconSize 0", "hide empty methods", "left to right direction", ""]
for pkg, names in packages.items():
    puml.append(f'package "{pkg}" {{')
    for name in names:
        puml.append(f"  class {name} {{")
        for f in attributes(models[name]):
            suffix = "[*]" if f.list else ("[0..1]" if f.optional else "")
            puml.append(f"    - {f.name} : {attr_type(f)}{suffix}")
        puml.append("  }")
    puml.append("}")
puml.append('package "11 Kiểu liệt kê" {')
for name, literals in enums.items():
    puml.append(f"  enum {name} {{\n    " + "\n    ".join(literals) + "\n  }")
puml.append("}")
for a in associations:
    arrow = "*--" if a["composite"] else "--"
    left = f'{a["target"]} "{mult_text(a["target_end"][1])}{(" " + a["target_end"][0]) if a["target_end"][0] else ""}"'
    right = f'"{mult_text(a["owner_end"][1])}{(" " + a["owner_end"][0]) if a["owner_end"][0] else ""}" {a["owner"]}'
    puml.append(f"{left} {arrow} {right}")
puml.append("@enduml")
(out / "ikiot-domain.puml").write_text("\n".join(puml) + "\n", encoding="utf-8")

# ---------------------------------------------------------------- Graphviz previews
previews = out / "previews"
previews.mkdir(exist_ok=True)


def label(name: str, full: bool) -> str:
    head = f'<TR><TD BGCOLOR="#E8EEF7"><B>{name}</B></TD></TR>'
    if not full:
        return f'<<TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" COLOR="#9AA5B1">{head}</TABLE>>'
    rows = []
    for f in attributes(models[name]):
        t = attr_type(f) + ("[*]" if f.list else ("[0..1]" if f.optional else ""))
        rows.append(f"- {f.name} : {html.escape(t)}")
    body = "<BR ALIGN=\"LEFT\"/>".join(rows) + "<BR ALIGN=\"LEFT\"/>" if rows else " "
    return (f'<<TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" COLOR="#4A5568">{head}'
            f'<TR><TD ALIGN="LEFT"><FONT POINT-SIZE="9">{body}</FONT></TD></TR></TABLE>>')


for number, (pkg, names) in enumerate(packages.items(), start=1):
    inside = set(names)
    core = pkg.startswith("01 ")
    # The account classes are referenced from every subsystem; their outside links are drawn there.
    edges = [a for a in associations if not a["tenant"] and (
        (a["owner"] in inside and a["target"] in inside) if core
        else (a["owner"] in inside or a["target"] in inside))]
    outside = {c for a in edges for c in (a["owner"], a["target"])} - inside
    dot = ['digraph G {', '  graph [rankdir=LR, splines=true, nodesep=0.4, ranksep=0.8, fontname="Helvetica",'
           f' label="{pkg} (lớp xám: thuộc phân hệ khác. Ẩn liên kết tới Business vì mọi lớp đều thuộc một Business)",'
           ' labelloc=t, fontsize=14];',
           '  node [shape=plaintext, fontname="Helvetica", fontsize=10];',
           '  edge [fontname="Helvetica", fontsize=8, dir=both, arrowhead=none, arrowtail=none, color="#4A5568"];']
    for name in names:
        dot.append(f"  {name} [label={label(name, True)}];")
    for name in sorted(outside):
        dot.append(f'  {name} [label={label(name, False)}, fontcolor="#718096"];')
    for a in edges:
        tail = ',arrowtail=diamond' if a["composite"] else ""
        tl = mult_text(a["target_end"][1]) + (f' {a["target_end"][0]}' if a["target_end"][0] else "")
        hl = mult_text(a["owner_end"][1]) + (f' {a["owner_end"][0]}' if a["owner_end"][0] else "")
        dot.append(f'  {a["target"]} -> {a["owner"]} [taillabel="{tl}", headlabel="{hl}"{tail}];')
    dot.append("}")
    src = previews / f"{number:02d}.dot"
    src.write_text("\n".join(dot), encoding="utf-8")
    slug = re.sub(r"\s+", "-", pkg)
    subprocess.run(["dot", "-Tsvg", str(src), "-o", str(previews / f"{slug}.svg")], check=True)
    subprocess.run(["dot", "-Tpng", "-Gdpi=110", str(src), "-o", str(previews / f"{slug}.png")], check=True)
    src.unlink()

print(f"{len(models)} classes, {len(enums)} enumerations, {len(associations)} associations, "
      f"{sum(a['composite'] for a in associations)} compositions, {len(types)} primitive types")

# ---------------------------------------------------------------- overview of subsystems
counts = {}
for a in associations:
    if a["tenant"]:
        continue
    src, dst = package_of[a["owner"]], package_of[a["target"]]
    if src != dst:
        counts[(src, dst)] = counts.get((src, dst), 0) + 1
dot = ['digraph G {', '  graph [rankdir=LR, pad=0.4, fontname="Helvetica", labelloc=t, fontsize=14, '
       'label="Tổng quan phân hệ: mũi tên A → B nghĩa là lớp trong A tham chiếu lớp trong B (số = số liên kết)"];',
       '  node [shape=box, style="rounded,filled", fillcolor="#E8EEF7", fontname="Helvetica", fontsize=11];',
       '  edge [fontname="Helvetica", fontsize=9, color="#4A5568"];']
for pkg, names in packages.items():
    dot.append(f'  "{pkg}" [label="{pkg}\\n{len(names)} lớp"];')
for (src, dst), n in sorted(counts.items()):
    dot.append(f'  "{src}" -> "{dst}" [label="{n}"];')
dot.append("}")
src = previews / "00.dot"
src.write_text("\n".join(dot), encoding="utf-8")
subprocess.run(["dot", "-Tsvg", str(src), "-o", str(previews / "00-Tong-quan-phan-he.svg")], check=True)
subprocess.run(["dot", "-Tpng", "-Gdpi=110", str(src), "-o", str(previews / "00-Tong-quan-phan-he.png")], check=True)
src.unlink()
