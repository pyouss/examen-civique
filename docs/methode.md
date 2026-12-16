# Méthode : comment l'examen est construit et comment le site l'imite

## Ce que dit le texte

L'[arrêté du 10 octobre 2025](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000052381620) (JO n° 240 du 12 octobre 2025, NOR INTV2527907A) fixe l'épreuve :

- un QCM de **40 questions** en français, avec **une seule bonne réponse** par question ;
- des **questions de connaissance**, rendues publiques par le ministère, et des **mises en situation**, qui ne le sont pas ;
- une durée de **45 minutes au maximum**, sur ordinateur ou tablette ;
- un seuil de réussite de **80 %**, soit 32 bonnes réponses ; une mauvaise réponse ou une absence de réponse vaut 0.

L'article 3 précise : « Chaque candidat devra répondre à un nombre équivalent de questions par thématique et notion ». Le tirage n'est donc pas uniforme sur toute la liste, mais **stratifié par notion** :

| Thématique | Notion | Questions à l'examen | Questions dans la liste | Chance par question |
|---|---|---:|---:|---:|
| Principes et valeurs de la République (11) | Devise et symboles | 3 | 21 | 14 % |
| | Laïcité | 2 | 14 | 14 % |
| | Mises en situation | 6 | non publiées | — |
| Système institutionnel et politique (6) | Démocratie et droit de vote | 3 | 16 | 19 % |
| | Organisation de la République | 2 | 24 | 8 % |
| | Institutions européennes | 1 | 14 | 7 % |
| Droits et devoirs (11) | Droits fondamentaux | 2 | 16 | 13 % |
| | Obligations et devoirs | 3 | 20 | 15 % |
| | Mises en situation | 6 | non publiées | — |
| Histoire, géographie et culture (8) | Périodes et personnages historiques | 3 | 30 | 10 % |
| | Territoires et géographie | 3 | 21 | 14 % |
| | Patrimoine français | 2 | 25 | 8 % |
| Vivre dans la société française (4) | S'installer et résider en France | 1 | 9 | 11 % |
| | L'accès aux soins | 1 | 9 | 11 % |
| | Travailler en France | 1 | 12 | 8 % |
| | Autorité parentale et système éducatif | 1 | 13 | 8 % |

Le texte ne dit pas comment les questions sont choisies à l'intérieur d'une notion. Le site suppose un tirage au hasard.

![Page Programme : tirage et couverture par notion](screenshots/programme.jpg)

## Rattachement des questions aux notions

Le PDF du ministère classe les questions par thématique, mais ne nomme pas les notions. Le rattachement ([`content/notions.py`](../content/notions.py)) suit l'ordre du PDF, où les questions d'une même notion sont regroupées, et le contenu de l'annexe I (référentiel). Deux cas relèvent d'un choix :

- **Démocratie et droit de vote / Organisation de la République** : les questions sur les conditions de vote et de candidature, l'État de droit et la séparation des pouvoirs sont classées en démocratie ; celles sur les institutions, les mandats et les collectivités en organisation.
- **Patrimoine / Géographie** : le Mont-Saint-Michel est classé en patrimoine.

## Ce que le site en tire

- **Examen blanc** : il tire exactement *k* questions dans chaque notion, comme le vrai examen.
- **Révision et Parcours complet** : à priorité égale, ils proposent d'abord les questions qui ont le plus de chances d'être tirées, c'est-à-dire *k* divisé par la taille de la notion.
- **Score attendu** : il fait la somme, notion par notion, de *k* multiplié par la probabilité moyenne de bien répondre. Cette probabilité est estimée à 50 % pour une question jamais vue, 40 % pour une question ratée la dernière fois, 80 % en cours d'apprentissage et 95 % une fois maîtrisée. C'est un ordre de grandeur, pas une prédiction.

## Limites

- Les **choix de réponse** ne sont pas publiés. Le jour de l'examen, les mauvaises réponses proposées peuvent être différentes : il vaut mieux comprendre la règle que retenir la forme de la réponse.
- Les **mises en situation** de l'examen sont inconnues. Celles du site couvrent les principes du référentiel (égalité, libertés, laïcité, droits et devoirs du quotidien), sans prétendre reproduire les vraies.
- La liste officielle peut évoluer. Elle est vérifiée sur la [page du ministère](https://www.immigration.interieur.gouv.fr/documentation/guides-textes-et-brochures/questions-de-connaissance-pour-lexamen-civique-nationalite-francaise.html), à jour au 16/12/2026 (même PDF que celui du 12/12/2025).
