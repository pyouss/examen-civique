# Examen civique · Entraînement

[![Déploiement](https://github.com/pyouss/examen-civique/actions/workflows/deploy.yml/badge.svg)](https://github.com/pyouss/examen-civique/actions/workflows/deploy.yml)
[![Site](https://img.shields.io/badge/site-pyouss.github.io%2Fexamen--civique-0055a4)](https://pyouss.github.io/examen-civique/)

Application web pour préparer l'**examen civique**, mention **naturalisation** : examens blancs tirés comme le vrai examen, cours racontés, fiches en cartes et révision espacée.

**→ [Ouvrir le site](https://pyouss.github.io/examen-civique/)**. Il fonctionne sur ordinateur et sur téléphone, sans compte et sans installation.

![Un cours raconté et sa fiche en cartes](docs/screenshots/cours.jpg)

## Fonctionnalités

| | |
|---|---|
| 📝 **Examen blanc** | 40 questions en 45 minutes, seuil à 32. Le tirage respecte le nombre de questions par notion fixé par l'arrêté (voir [Méthode](docs/methode.md)). |
| 📖 **Cours racontés** | Un mini-cours par notion du programme, pour comprendre par des histoires plutôt que par cœur : photos et cartes (Wikimedia Commons), frises chronologiques, schémas et un « à retenir » par partie. |
| 🃏 **Fiches éclair** | 196 cartes question → réponse → explication, une à la fois : « je savais » ou « à revoir », puis on reprend les ratées. |
| 🗓️ **Jeu des dates** | 40 événements datés : avant ou après ?, quelle année ?, remets dans l'ordre. Option « dates demandées à l'examen ». |
| 🔁 **Révision intelligente** | Boîtes de Leitner. Les questions ratées reviennent, et à échéance égale passent d'abord celles qui ont le plus de chances de tomber. |
| 🧭 **Parcours complet** | Fait passer par toutes les questions jamais réussies, pour ne rien laisser de côté. |
| 📊 **Programme et bilan** | Chance de tirage par question, couverture par notion, score attendu estimé, évolution des examens blancs. |

Les résultats restent dans le navigateur. On peut les exporter et les importer pour changer d'appareil (page Bilan).

## Le contenu

| | Nombre | Origine |
|---|---:|---|
| Questions de connaissance | 259 | **Liste officielle** du ministère de l'Intérieur (12/12/2025). Choix de réponses et explications rédigés pour l'entraînement. |
| Mises en situation | 73 | Rédigées d'après le référentiel. Le ministère ne publie pas les vraies. |
| Cours | 16 | Un par notion de l'arrêté du 10 octobre 2025. |
| Cartes de fiche | 196 | Tirées des cours. |
| Images | 55 | Wikimedia Commons (domaine public ou licence libre), affichées depuis Commons avec auteur et licence. |
| Dates | 40 | Événements du programme, dont 27 demandés dans la liste officielle. |

> [!IMPORTANT]
> Ce projet n'est pas officiel. Seuls les **intitulés** des questions de connaissance viennent du ministère, qui ne publie ni les choix de réponse ni les mises en situation. Tout le reste a été rédigé pour s'entraîner et relu, mais peut contenir des erreurs. En cas de doute, la référence reste [service-public.gouv.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F39426).

## Structure

```
├── public/                  Le site, servi tel quel (GitHub Pages ou nginx)
│   ├── index.html
│   ├── js/app.js            Application (vanilla JS, sans dépendance)
│   ├── css/style.css
│   ├── content/             Banque de questions et cours (générés, sauf questions.js)
│   └── vendor/              Palette et polices partagées
├── content/                 Sources éditables
│   ├── official/            Liste officielle (PDF + JSON) et réponses rédigées
│   ├── notions.py           Rattachement de chaque question à une notion de l'arrêté
│   ├── situations.json      Mises en situation
│   ├── lessons/             Cours, médias et cartes, un fichier par thème
│   └── dates.json           Événements du jeu des dates
├── scripts/
│   ├── build.py             Valide content/ et génère public/content/
│   ├── check_media.py       Vérifie que les images existent sur Commons (auteur, licence)
│   └── serve.py             Serveur local (historique enregistré dans data/)
└── docs/methode.md          Règles de l'examen, tirage, sources
```

## Développement

Il faut seulement Python 3.

```sh
python scripts/build.py     # après toute modification dans content/
python scripts/serve.py     # http://127.0.0.1:8830
```

`build.py` refuse de générer si une question n'a pas exactement 4 choix distincts, n'a pas de notion, ou si un cours ne couvre pas toutes les questions de sa notion. En local, l'historique est écrit dans `data/results.json`, qui n'est pas versionné.

Chaque push sur `main` lance [`deploy.yml`](.github/workflows/deploy.yml) : il vérifie que `public/content/` est à jour (`build.py --check`), puis publie `public/` sur GitHub Pages.

## Sources

- [Arrêté du 10 octobre 2025](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000052381620) relatif au programme, aux épreuves et aux modalités d'organisation de l'examen civique (NOR INTV2527907A)
- [Liste officielle des questions de connaissance, mention naturalisation](https://www.immigration.interieur.gouv.fr/documentation/guides-textes-et-brochures/questions-de-connaissance-pour-lexamen-civique-nationalite-francaise.html) (ministère de l'Intérieur)
- [Informations générales sur l'examen civique](https://formation-civique.interieur.gouv.fr/examen-civique/informations-g%C3%A9n%C3%A9rales-sur-lexamen-civique/)
