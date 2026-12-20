"""Rattache chaque question officielle à une notion de l'arrêté du 10 octobre 2025 (art. 3).

Le PDF du ministère ne nomme pas les notions : le classement suit l'ordre du PDF (les questions
y sont groupées par notion) et le contenu de l'annexe I (référentiel). Il sert à tirer les examens
blancs comme le vrai examen : un nombre fixe de questions par notion.
"""

def r(prefix, a, b):
    return [f"{prefix}{i:02d}" for i in range(a, b + 1)]

NOTIONS = {
    # code: (thème, nom, questions tirées à l'examen)
    "P1": ("P", "Devise et symboles de la République", 3),
    "P2": ("P", "Laïcité", 2),
    "PM": ("P", "Mises en situation", 6),
    "I1": ("I", "Démocratie et droit de vote", 3),
    "I2": ("I", "Organisation de la République française", 2),
    "I3": ("I", "Institutions européennes", 1),
    "D1": ("D", "Droits fondamentaux", 2),
    "D2": ("D", "Obligations et devoirs des personnes résidant en France", 3),
    "DM": ("D", "Mises en situation", 6),
    "H1": ("H", "Principales périodes et personnages historiques", 3),
    "H2": ("H", "Territoires et géographie", 3),
    "H3": ("H", "Patrimoine français", 2),
    "S1": ("S", "S'installer et résider en France", 1),
    "S2": ("S", "L'accès aux soins", 1),
    "S3": ("S", "Travailler en France", 1),
    "S4": ("S", "Autorité parentale et système éducatif", 1),
}

I1 = [3, 5, 6, 7, 11, 12, 13, 14, 16, 17, 18, 25, 26, 2, 10, 34]
H3 = list(range(31, 44)) + list(range(45, 57))
S1 = [1, 2, 3, 4, 5, 6, 7, 12, 13]
S2 = [8, 9] + list(range(14, 21))
S3 = list(range(21, 32)) + [42]

MAP = {}
MAP.update({i: "P1" for i in r("OP", 1, 21)})
MAP.update({i: "P2" for i in r("OP", 22, 35)})
MAP.update({f"OI{n:02d}": ("I1" if n in I1 else "I2") for n in range(1, 41)})
MAP.update({i: "I3" for i in r("OI", 41, 54)})
MAP.update({i: "D1" for i in r("OD", 1, 16)})
MAP.update({i: "D2" for i in r("OD", 17, 40)})
MAP.update({f"OH{n:02d}": ("H1" if n <= 30 else "H3" if n in H3 else "H2") for n in range(1, 78)})
MAP.update({f"OS{n:02d}": ("S1" if n in S1 else "S2" if n in S2 else "S3" if n in S3 else "S4") for n in range(1, 44)})

# Lignes en gras du PDF, absentes de sa couche texte : ajoutées le 20/12/2026, numérotées à la suite.
MAP.update({"OP36": "P1", "OP37": "P1", "OP38": "P2",
            "OI55": "I3", "OI56": "I3", "OI57": "I3",
            "OD41": "D2",
            "OH78": "H1", "OH79": "H1", "OH80": "H1", "OH81": "H1", "OH82": "H3", "OH83": "H2", "OH84": "H2",
            "OS44": "S2"})
