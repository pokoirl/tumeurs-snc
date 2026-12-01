# Construit book.json (données + cartes + fiches) à partir de content.py.
import json, html, sys
from content import COURS, BOX, T, EXTRA, LIST_KEY, PIEGES, INDICES, SEMIO, SIGNATURE, PLAN

VERSION = sys.argv[1] if len(sys.argv) > 1 else "tumeurs-v1"
TUM = {t["id"]: t for t in T}
N1, N2, N3 = "Niveau 1 · Noms et sièges", "Niveau 2 · Différencier", "Niveau 3 · Détails"
COUCHES = [N1, N2, N3]
e = html.escape

def item(s):
    if " :: " in s:
        label, key = s.split(" :: ", 1)
    else:
        label, key = s, s.lower()
    return {"label": label.strip(), "key": key.strip()}

def name_of(i):
    return TUM[i]["nom"] if i in TUM else EXTRA[i][0]

def list_key(i):
    if i in LIST_KEY: return LIST_KEY[i]
    if i in TUM: return TUM[i]["alts"][0]
    return EXTRA[i][1]

NODE = {x[0]: x for x in PLAN}
def siege_path(sid):
    out = []
    while sid:
        out.append(NODE[sid][1]); sid = NODE[sid][2]
    return " › ".join(reversed(out))
def child_label(c): return NODE[c][1] if c in NODE else name_of(c)
def child_key(c): return NODE[c][3] if c in NODE else list_key(c)

cards = []
def card(**c):
    for it in c.get("items", []):
        assert it["key"] and it["key"] != ".", c["id"]
    cards.append(c)

order = {"ST": 0, "FCP": 1}
tums = sorted(T, key=lambda t: order[t["cours"]])  # ordre du livre, cours par cours

# --- Couche 1 : Carte ---
# Plan du cours, de haut en bas (largeur d'abord) : le squelette avant les détails
queue = [n[0] for n in PLAN if n[2] is None]
while queue:
    nid = queue.pop(0)
    _, titre, parent, key, kids, fid = NODE[nid]
    queue += [k for k in kids if k in NODE]
    if len(kids) < 2: continue
    allnodes = all(k in NODE for k in kids)
    card(id=f"N:{nid}", couche=N1, cours="FCP" if nid.startswith("FCP") else "ST", type="Plan du cours",
         prompt=[siege_path(nid)], ask="Quelles parties ?" if allnodes else "Lesquelles ?",
         items=[{"label": child_label(k), "key": child_key(k)} for k in kids],
         expected=[child_label(k) for k in kids], fiche=fid, siege=nid)

for t in tums:
    its = [item(x) for x in t["ou"]]
    card(id=f"O:{t['id']}", couche=N1, cours=t["cours"], type="Où ?",
         prompt=[t["nom"]], ask="Siège(s) ?", items=its, expected=[x["label"] for x in its], fiche=t["id"])
for t in tums:
    fam = [item(x) for x in t["famille"]]
    nat = [item(x) for x in t["nature"]]
    check = fam + [x for x in nat if x["key"] != "."]
    card(id=f"F:{t['id']}", couche=N2, cours=t["cours"], type="Famille / grade",
         prompt=[t["nom"]], ask="Famille et nature / grade ?", items=check,
         expected=[f"Famille : {fam[0]['label']}"] + [f"Nature / grade : {x['label']}" for x in nat], fiche=t["id"])

# --- Couche 2 : Indices ---
for t in tums:
    for k, clues in enumerate(t["indices"]):
        card(id=f"Q:{t['id']}:{k}", couche=N2, cours=t["cours"], type="Qui suis-je ?",
             prompt=clues, ask="Diagnostic ?", kind="name", names=t["alts"], expected=[t["nom"]], fiche=t["id"])
for iid, clues, ask, ans, keys, fid in INDICES:
    card(id=f"I:{iid}", couche=N2, cours=TUM[fid]["cours"], type="Qui suis-je ?",
         prompt=clues, ask=ask, items=[{"label": k, "key": k} for k in keys], expected=[ans], fiche=fid, hidekeys=True)
for pid, titre, ask, ans, keys, fids in PIEGES:
    card(id=f"P:{pid}", couche=N2, cours=TUM[fids[0]]["cours"] if fids else "ST", type="Pièges",
         prompt=[titre], ask=ask, items=[{"label": k, "key": k} for k in keys], expected=[ans],
         fiche=fids[0] if fids else None, hidekeys=True)
for sid, q, ans, keys in SEMIO:
    card(id=f"S:{sid}", couche=N3, cours="ST", type="Sémiologie",
         prompt=[q], ask="", items=[{"label": k, "key": k} for k in keys], expected=[ans], fiche=None, hidekeys=True)

# --- Couche 3 : Grille ---
for t in tums:
    for b in BOX:
        if b not in t["profil"]: continue
        txt, keys = t["profil"][b]
        sig = b in SIGNATURE.get(t["id"], [])
        card(id=f"G:{t['id']}:{b}", couche=N2 if sig else N3, cours=t["cours"], type="Signe clé" if sig else "Grille",
             prompt=[t["nom"]], ask=f"{b} ?", items=[{"label": k, "key": k} for k in keys],
             expected=[txt], fiche=t["id"], hidekeys=True, box=b)

RANK = {"Plan du cours": 0, "Où ?": 1, "Famille / grade": 2, "Signe clé": 3, "Qui suis-je ?": 4, "Pièges": 5, "Grille": 6, "Sémiologie": 7}
for i, c in enumerate(cards):
    c["order"] = COUCHES.index(c["couche"]) * 100000 + RANK[c["type"]] * 1000 + i
    c.setdefault("kind", "list")

# --- Fiches HTML ---
where = {}
for nid, titre, parent, key, kids, fid in PLAN:
    for k in kids:
        if k not in NODE: where.setdefault(k, []).append(nid)
fiches = {}
for t in T:
    h = [f'<div class="fiche"><h1>{e(t["nom"])}</h1>',
         f'<p class="meta">{e([c["titre"] for c in COURS if c["code"] == t["cours"]][0])}</p>',
         '<table class="kv">',
         f'<tr><th>Famille</th><td>{e(item(t["famille"][0])["label"])}</td></tr>',
         f'<tr><th>Nature / grade</th><td>{e(" ; ".join(item(x)["label"] for x in t["nature"]))}</td></tr>',
         f'<tr><th>Siège</th><td>{e(" ; ".join(item(x)["label"] for x in t["ou"]))}</td></tr></table>']
    if t["profil"]:
        h.append('<h2>Grille</h2><table class="kv">' + "".join(
            f'<tr><th>{e(b)}</th><td>{e(t["profil"][b][0])}</td></tr>' for b in BOX if b in t["profil"]) + '</table>')
    h.append('<h2>Notes</h2><ul>' + "".join(f'<li>{e(n)}</li>' for n in t["notes"]) + '</ul>')
    if t["id"] in where:
        h.append('<h2>Place dans le plan du cours</h2><ul>' + "".join(f'<li>{e(siege_path(s))}</li>' for s in where[t["id"]]) + '</ul>')
    h.append('</div>')
    fiches[t["id"]] = "".join(h)

book = {
    "version": VERSION, "couches": COUCHES, "cours": COURS,
    "plan": [{"id": n, "titre": ti, "parent": p, "fiche": f, "cle": key,
              "enfants": [{"node": k} if k in NODE else {"id": k, "nom": name_of(k), "fiche": k in TUM, "cle": list_key(k)} for k in kids]}
             for n, ti, p, key, kids, f in PLAN],
    "tumeurs": [{"id": t["id"], "nom": t["nom"], "cours": t["cours"]} for t in T],
    "fiches": fiches, "cartes": cards,
}
ids = [c["id"] for c in cards]
assert len(ids) == len(set(ids)), "doublons"
json.dump(book, open("../app/book.json", "w"), ensure_ascii=False, indent=0)
from collections import Counter
print(len(cards), "cartes", Counter(c["type"] for c in cards))
