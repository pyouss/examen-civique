"""Génère public/content/*.js à partir des sources de content/, après validation.

    python scripts/build.py           # valide puis écrit les fichiers
    python scripts/build.py --check   # valide et échoue si un fichier généré n'est pas à jour (CI)

Sources :
- content/official/questions.json : intitulés de la liste officielle « naturalisation »
  (ministère de l'Intérieur, 12/12/2025), avec id et thème ;
- content/official/answers.json   : 4 choix (a[0] = bonne réponse) et explication, rédigés pour l'entraînement ;
  pour les questions dont la bonne réponse peut changer à l'examen (« Quel pays a été une colonie
  française ? »), alt = autres bonnes réponses et w = mauvaises réponses en réserve, tirées au hasard ;
- content/notions.py               : rattachement de chaque question à une notion de l'arrêté du 10/10/2025 ;
- content/situations.json          : mises en situation rédigées pour l'entraînement ;
- content/lessons/{P,I,D,H,S}.json : cours racontés et cartes de fiche, un par notion ;
- content/dates.json                : événements datés pour le jeu des dates.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
OUT = ROOT / "public" / "content"
sys.path.insert(0, str(CONTENT))
from notions import MAP, NOTIONS  # noqa: E402

problems = []


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def check_choices(i, a):
    if len(a) != 4 or len(set(a)) != 4:
        problems.append(f"{i} : il faut 4 choix distincts")
        return False
    return True


def js(header, name, data):
    return "".join(f"// {line}\n" for line in header) + f"const {name} = " + json.dumps(data, ensure_ascii=False, indent=0) + ";\n"


# ---------- Questions officielles ----------
answers = {a["id"]: a for a in load(CONTENT / "official" / "answers.json")}
official = []
for q in load(CONTENT / "official" / "questions.json"):
    a, n = answers.get(q["id"]), MAP.get(q["id"])
    if not a:
        problems.append(f"{q['id']} : pas de réponse")
    elif not n or NOTIONS[n][0] != q["t"]:
        problems.append(f"{q['id']} : notion manquante ou hors thème")
    elif check_choices(q["id"], a["a"]):
        x = {"id": q["id"], "t": q["t"], "n": n, "o": 1, "q": q["q"], "a": a["a"], "e": a["e"]}
        # Réponse « une parmi une catégorie » : autres bonnes réponses (alt) et mauvaises en réserve (w).
        alt, w = a.get("alt", []), a.get("w", [])
        every = a["a"] + alt + w
        if len(set(every)) != len(every):
            problems.append(f"{q['id']} : une réponse apparaît deux fois entre a, alt et w")
        if alt: x["alt"] = alt
        if w: x["w"] = w
        official.append(x)
problems += [f"{i} : réponse sans question" for i in sorted(set(answers) - {q["id"] for q in official})]

# ---------- Mises en situation ----------
hand_written = (OUT / "questions.js").read_text(encoding="utf-8")
situations, seen = [], set()
for x in load(CONTENT / "situations.json"):
    i = x.get("id", "?")
    if x.get("t") not in ("P", "D"):
        problems.append(f"{i} : thème P ou D attendu")
    elif i in seen or f'id: "{i}"' in hand_written:
        problems.append(f"{i} : id déjà utilisé")
    elif check_choices(i, x.get("a", [])):
        seen.add(i)
        situations.append({"id": i, "t": x["t"], "s": 1, "tag": x.get("n", ""), "q": x["q"], "a": x["a"], "e": x["e"]})

# ---------- Cours ----------
ORDER = list(NOTIONS)
ids_by_notion = {n: {q["id"] for q in official if q["n"] == n} for n in ORDER}
ids_by_notion["PM"] = set(re.findall(r'id: "(PS\d+)"', hand_written)) | {s["id"] for s in situations if s["t"] == "P"}
ids_by_notion["DM"] = set(re.findall(r'id: "(DS\d+)"', hand_written)) | {s["id"] for s in situations if s["t"] == "D"}
lessons = {}
for f in sorted((CONTENT / "lessons").glob("*.json")):
    for x in load(f):
        n = x.get("n")
        for k in ("title", "sections", "cards"):
            if not x.get(k):
                problems.append(f"cours {n} : champ {k} vide")
        bad_cards = [k for k, c in enumerate(x.get("cards", []), 1) if not c.get("q") or not c.get("a")]
        if bad_cards:
            problems.append(f"cours {n} : cartes sans question ou sans réponse ({bad_cards})")
        if any(not sec.get("key") for sec in x.get("sections", [])):
            problems.append(f"cours {n} : une partie n'a pas de phrase « à retenir » (key)")
        for sec in x.get("sections", []):
            for m in sec.get("media", []):
                if m.get("type") not in ("image", "timeline", "boxes", "table"):
                    problems.append(f"cours {n} : média de type inconnu {m.get('type')!r}")
                elif m["type"] == "image" and not (m.get("file") and m.get("caption") and m.get("credit")):
                    problems.append(f"cours {n} : image sans fichier, légende ou crédit")
        missing = ids_by_notion.get(n, set()) - set(x.get("covers", []))
        if missing:
            problems.append(f"cours {n} : ne couvre pas {', '.join(sorted(missing))}")
        lessons[n] = {k: x.get(k, []) for k in ("n", "title", "intro", "goals", "sections", "memo", "cards", "pieges", "covers")}
problems += [f"notion {n} sans cours" for n in ORDER if n not in lessons]

# ---------- Jeu des dates ----------
dates = load(CONTENT / "dates.json")
for d in dates:
    if not all(d.get(k) for k in ("y", "d", "t")) or d.get("n") not in NOTIONS:
        problems.append(f"date {d.get('d')} : champs y, d, t ou notion manquants")
dates.sort(key=lambda d: d["y"])

if problems:
    sys.exit("Erreurs :\n- " + "\n- ".join(problems))

files = {
    "official.js": js(["Généré par scripts/build.py — ne pas modifier à la main.",
                       "Intitulés : liste officielle des questions de connaissance, mention naturalisation (ministère de l'Intérieur, 12/12/2025).",
                       "Choix de réponses et explications : rédigés pour l'entraînement (non publiés par le ministère)."],
                      "OFFICIAL_QUESTIONS", official),
    "situations.js": js(["Généré par scripts/build.py — ne pas modifier à la main.",
                         "Mises en situation rédigées pour l'entraînement (le ministère ne les publie pas)."],
                        "SITUATIONS", situations),
    "dates.js": js(["Généré par scripts/build.py — ne pas modifier à la main.",
                    "Événements datés pour le jeu des dates (y : année décimale pour le tri, exam : date demandée dans la liste officielle)."],
                   "DATES", dates),
    "lessons.js": js(["Généré par scripts/build.py — ne pas modifier à la main.",
                      "Cours racontés et cartes de fiche, un par notion du programme officiel."],
                     "LESSONS", [lessons[n] for n in ORDER]),
}

if "--check" in sys.argv:
    stale = [name for name, text in files.items() if (OUT / name).read_text(encoding="utf-8") != text]
    if stale:
        sys.exit("Fichiers générés pas à jour : " + ", ".join(stale) + " — lancez python scripts/build.py")
    print(f"OK : {len(official)} questions officielles, {len(situations)} mises en situation, {len(lessons)} cours, {len(dates)} dates, fichiers à jour.")
else:
    for name, text in files.items():
        (OUT / name).write_text(text, encoding="utf-8", newline="\n")
    print(f"{len(official)} questions officielles, {len(situations)} mises en situation, {len(lessons)} cours, {len(dates)} dates → public/content/")
