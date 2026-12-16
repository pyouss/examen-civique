"""Vérifie les images des cours sur Wikimedia Commons et complète crédit et licence.

    python scripts/check_media.py          # signale les fichiers introuvables
    python scripts/check_media.py --fix    # écrit aussi l'auteur et la licence trouvés dans content/lessons/*.json

Les images ne sont pas copiées dans le dépôt : le site les affiche depuis Commons.
"""
import html
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = "https://commons.wikimedia.org/w/api.php"
UA = {"User-Agent": "examen-civique-media-check/1.0 (static training site)"}


def info(files):
    """Renvoie {titre: (auteur, licence)} pour les fichiers qui existent."""
    out = {}
    for i in range(0, len(files), 40):
        q = urllib.parse.urlencode({"action": "query", "format": "json", "prop": "imageinfo", "iiprop": "extmetadata",
                                    "titles": "|".join("File:" + f for f in files[i:i + 40])})
        with urllib.request.urlopen(urllib.request.Request(f"{API}?{q}", headers=UA), timeout=30) as r:
            data = json.load(r)
        norm = {n["to"]: n["from"] for n in data["query"].get("normalized", [])}
        for p in data["query"]["pages"].values():
            if "missing" in p or "imageinfo" not in p:
                continue
            meta = p["imageinfo"][0].get("extmetadata", {})
            artist = re.sub(r"<[^>]+>", "", html.unescape(meta.get("Artist", {}).get("value", ""))).strip() or "Auteur inconnu"
            lic = meta.get("LicenseShortName", {}).get("value", "")
            title = norm.get(p["title"], p["title"])
            out[title.removeprefix("File:")] = (artist[:80], lic)
    return out


def main():
    fix = "--fix" in sys.argv
    lessons = {f: json.loads(f.read_text(encoding="utf-8")) for f in sorted((ROOT / "content" / "lessons").glob("*.json"))}
    images = [m for ls in lessons.values() for l in ls for s in l["sections"] for m in s.get("media", []) if m.get("type") == "image"]
    files = sorted({m["file"].removeprefix("File:") for m in images})
    found = info(files)
    missing = [f for f in files if f not in found and f.replace("_", " ") not in found]
    for m in images:
        f = m["file"].removeprefix("File:")
        meta = found.get(f) or found.get(f.replace("_", " "))
        if fix and meta:
            m["credit"], m["license"] = meta
    if fix:
        for f, ls in lessons.items():
            f.write_text(json.dumps(ls, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(files)} images, {len(files) - len(missing)} trouvées sur Commons.")
    if missing:
        sys.exit("Introuvables :\n- " + "\n- ".join(missing))


if __name__ == "__main__":
    main()
