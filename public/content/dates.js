// Généré par scripts/build.py — ne pas modifier à la main.
// Événements datés pour le jeu des dates (y : année décimale pour le tri, exam : date demandée dans la liste officielle).
const DATES = [
{
"y": 1789.54,
"d": "14 juillet 1789",
"t": "Prise de la Bastille, début de la Révolution française",
"x": "Le 14 juillet est devenu la fête nationale.",
"n": "H1",
"exam": true
},
{
"y": 1789.65,
"d": "26 août 1789",
"t": "Déclaration des droits de l'homme et du citoyen",
"x": "« Les hommes naissent et demeurent libres et égaux en droits. »",
"n": "D1",
"exam": true
},
{
"y": 1790.54,
"d": "14 juillet 1790",
"t": "Fête de la Fédération",
"x": "Un an après la Bastille, la fête de l'unité nationale ; le 14 juillet commémore les deux.",
"n": "P1",
"exam": true
},
{
"y": 1792.3,
"d": "1792",
"t": "Rouget de Lisle compose La Marseillaise",
"x": "Chant de guerre de l'armée du Rhin, devenu l'hymne national.",
"n": "P1",
"exam": false
},
{
"y": 1792.72,
"d": "septembre 1792",
"t": "Proclamation de la Ire République",
"x": "La monarchie est abolie.",
"n": "H1",
"exam": false
},
{
"y": 1793.05,
"d": "21 janvier 1793",
"t": "Louis XVI est guillotiné",
"x": "Place de la Concorde, à Paris.",
"n": "H1",
"exam": false
},
{
"y": 1794.1,
"d": "1794",
"t": "Première abolition de l'esclavage",
"x": "Annulée par Napoléon en 1802.",
"n": "H1",
"exam": false
},
{
"y": 1804.2,
"d": "1804",
"t": "Code civil",
"x": "Le « Code Napoléon » fixe les règles de la vie civile.",
"n": "H1",
"exam": true
},
{
"y": 1804.92,
"d": "1804",
"t": "Napoléon Ier devient empereur",
"x": "Sacré à Notre-Dame de Paris le 2 décembre 1804.",
"n": "H1",
"exam": true
},
{
"y": 1848.3,
"d": "1848",
"t": "Abolition définitive de l'esclavage",
"x": "Grâce à Victor Schœlcher.",
"n": "H1",
"exam": true
},
{
"y": 1848.35,
"d": "1848",
"t": "Suffrage universel masculin",
"x": "Tous les hommes majeurs peuvent voter ; les femmes devront attendre 1944.",
"n": "I1",
"exam": false
},
{
"y": 1870.67,
"d": "4 septembre 1870",
"t": "Proclamation de la IIIe République",
"x": "La République s'installe durablement.",
"n": "H1",
"exam": false
},
{
"y": 1880.5,
"d": "1880",
"t": "Le 14 juillet devient la fête nationale",
"x": "Loi du 6 juillet 1880.",
"n": "P1",
"exam": false
},
{
"y": 1881.45,
"d": "1881",
"t": "École publique gratuite (lois Jules Ferry)",
"x": "En 1882, elle devient aussi obligatoire et laïque.",
"n": "H1",
"exam": true
},
{
"y": 1889.4,
"d": "1889",
"t": "Construction de la tour Eiffel",
"x": "Pour l'Exposition universelle, centenaire de la Révolution.",
"n": "H3",
"exam": true
},
{
"y": 1901.5,
"d": "1er juillet 1901",
"t": "Loi sur la liberté d'association",
"x": "On peut créer une association librement.",
"n": "P1",
"exam": true
},
{
"y": 1905.94,
"d": "9 décembre 1905",
"t": "Loi de séparation des Églises et de l'État",
"x": "Texte fondateur de la laïcité ; le 9 décembre est la journée de la laïcité.",
"n": "P2",
"exam": true
},
{
"y": 1914.6,
"d": "1914",
"t": "Début de la Première Guerre mondiale",
"x": "1914-1918.",
"n": "H1",
"exam": true
},
{
"y": 1918.86,
"d": "11 novembre 1918",
"t": "Armistice de la Première Guerre mondiale",
"x": "Le 11 novembre est un jour férié.",
"n": "H1",
"exam": true
},
{
"y": 1939.67,
"d": "1939",
"t": "Début de la Seconde Guerre mondiale",
"x": "1939-1945.",
"n": "H1",
"exam": true
},
{
"y": 1940.46,
"d": "18 juin 1940",
"t": "Appel du général de Gaulle à la résistance",
"x": "Lancé depuis Londres, à la radio de la BBC.",
"n": "H1",
"exam": true
},
{
"y": 1944.3,
"d": "1944",
"t": "Les femmes obtiennent le droit de vote",
"x": "Elles votent pour la première fois en 1945.",
"n": "H1",
"exam": true
},
{
"y": 1944.43,
"d": "6 juin 1944",
"t": "Débarquement en Normandie",
"x": "Les Alliés débarquent sur les plages normandes.",
"n": "H1",
"exam": true
},
{
"y": 1944.65,
"d": "25 août 1944",
"t": "Libération de Paris",
"x": "Paris est libéré après quatre ans d'occupation.",
"n": "H1",
"exam": true
},
{
"y": 1945.35,
"d": "8 mai 1945",
"t": "Victoire des Alliés en Europe",
"x": "Fin de la Seconde Guerre mondiale en Europe ; jour férié.",
"n": "H1",
"exam": true
},
{
"y": 1945.8,
"d": "1945",
"t": "Création de la Sécurité sociale",
"x": "Protection de tous contre la maladie, la vieillesse…",
"n": "P1",
"exam": true
},
{
"y": 1945.82,
"d": "1945",
"t": "Création de l'ONU",
"x": "Organisation des Nations unies, pour maintenir la paix.",
"n": "H1",
"exam": true
},
{
"y": 1951.3,
"d": "1951",
"t": "CECA, première étape de la construction européenne",
"x": "Communauté européenne du charbon et de l'acier.",
"n": "H1",
"exam": true
},
{
"y": 1957.23,
"d": "1957",
"t": "Traité de Rome : naissance de la CEE",
"x": "Six pays fondateurs, dont la France et l'Italie.",
"n": "H1",
"exam": false
},
{
"y": 1958.76,
"d": "4 octobre 1958",
"t": "Constitution de la Ve République",
"x": "Le régime actuel, voulu par le général de Gaulle.",
"n": "I2",
"exam": false
},
{
"y": 1962.8,
"d": "1962",
"t": "Élection du président au suffrage universel direct",
"x": "Adoptée par référendum ; première élection en 1965.",
"n": "H1",
"exam": true
},
{
"y": 1974.5,
"d": "1974",
"t": "La majorité passe à 18 ans",
"x": "Âge de la majorité civile et du droit de vote.",
"n": "D2",
"exam": false
},
{
"y": 1975.05,
"d": "1975",
"t": "Loi Veil sur l'IVG",
"x": "L'avortement est autorisé en France.",
"n": "S2",
"exam": false
},
{
"y": 1981.75,
"d": "1981",
"t": "Abolition de la peine de mort",
"x": "Sous le président François Mitterrand, portée par Robert Badinter.",
"n": "H1",
"exam": true
},
{
"y": 1992.1,
"d": "1992",
"t": "Traité de Maastricht : naissance de l'Union européenne",
"x": "Il crée aussi la citoyenneté européenne.",
"n": "I3",
"exam": true
},
{
"y": 2002.0,
"d": "1er janvier 2002",
"t": "L'euro devient la monnaie en France",
"x": "Pièces et billets en euros remplacent le franc.",
"n": "H1",
"exam": true
},
{
"y": 2004.2,
"d": "2004",
"t": "Loi sur les signes religieux à l'école publique",
"x": "Les signes ostensibles sont interdits aux élèves.",
"n": "P2",
"exam": false
},
{
"y": 2011.25,
"d": "2011",
"t": "Mayotte devient le 101e département",
"x": "Le 5e département d'outre-mer.",
"n": "H2",
"exam": true
},
{
"y": 2016.0,
"d": "2016",
"t": "La métropole passe à 13 régions",
"x": "Par exemple Auvergne-Rhône-Alpes, chef-lieu Lyon.",
"n": "H2",
"exam": false
},
{
"y": 2020.08,
"d": "2020",
"t": "Le Royaume-Uni quitte l'Union européenne (Brexit)",
"x": "L'UE compte désormais 27 États.",
"n": "I3",
"exam": true
}
];
