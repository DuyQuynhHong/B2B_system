"""Parse a Prisma schema into models, enums and paired relations."""
import re
from dataclasses import dataclass, field

@dataclass
class Field:
    name: str
    type: str
    optional: bool
    list: bool
    attrs: str
    relation_name: str | None = None
    fk_fields: list = field(default_factory=list)

@dataclass
class Model:
    name: str
    fields: list
    doc: str = ""

def parse(text: str):
    models, enums = {}, {}
    for kind, name, body in re.findall(r"^(model|enum)\s+(\w+)\s*\{(.*?)^\}", text, re.S | re.M):
        lines = [l.strip() for l in body.splitlines()]
        lines = [l for l in lines if l and not l.startswith("//") and not l.startswith("@@")]
        if kind == "enum":
            enums[name] = [l.split()[0] for l in lines]
            continue
        fields = []
        for l in lines:
            m = re.match(r"(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)", l)
            if not m:
                continue
            f = Field(m[1], m[2], bool(m[4]), bool(m[3]), m[5])
            rel = re.search(r"@relation\(([^)]*)\)", f.attrs)
            if rel:
                args = rel[1]
                nm = re.match(r'\s*"([^"]+)"', args) or re.search(r'name:\s*"([^"]+)"', args)
                f.relation_name = nm[1] if nm else None
                fk = re.search(r"fields:\s*\[([^\]]*)\]", args)
                f.fk_fields = [x.strip() for x in fk[1].split(",")] if fk else []
            fields.append(f)
        models[name] = Model(name, fields)
    return models, enums

def relations(models):
    """Return list of (owner_model, owner_field, target_model, back_field_or_None)."""
    used = set()
    result = []
    for m in models.values():
        for f in m.fields:
            if f.type in models and f.fk_fields:
                target = models[f.type]
                cands = [g for g in target.fields if g.type == m.name and not g.fk_fields
                         and g.relation_name == f.relation_name and (target.name, g.name) not in used
                         and not (target.name == m.name and g.name == f.name)]
                back = cands[0] if cands else None
                if back:
                    used.add((target.name, back.name))
                result.append((m, f, target, back))
    # back-relation fields never matched (implicit m2m or unmatched)
    orphans = [(m.name, f.name) for m in models.values() for f in m.fields
               if f.type in models and not f.fk_fields and (m.name, f.name) not in used]
    return result, orphans
