// À chaque mise à jour : changer VERSION ici ET dans sw.js, et ajouter une entrée en tête de CHANGES.
export const VERSION = '1.3.0';

export const CHANGES = [
  {
    version: '1.3.0',
    date: '2026-12-01',
    items: [
      "Mode Réciter (onglet Plan) : choisir un chapitre ou une section, écrire tout le plan de mémoire, puis voir chaque titre et chaque tumeur cochés ✓ / ✗.",
      "Le dernier score de chaque chapitre s'affiche dans la liste.",
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-01',
    items: [
      "Niveau 1 suit le plan du cours : chaque carte = un titre du cours → ses sous-parties ou ses tumeurs, de haut en bas (sus-tentoriel → intra-axial → gliomes → astrocytomes → grade I…).",
      "But : pouvoir réciter « Imagerie des tumeurs sus-tentorielles / de la ligne médiane / de la FCP » dans l'ordre du cours.",
      "Le diagnostic différentiel des tumeurs intra-axiales est dans le plan.",
      "Onglet Carte → Plan du cours, avec les fiches.",
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-01',
    items: [
      "Cartes réparties en 3 niveaux, les nouvelles cartes arrivent niveau par niveau : 1 · Noms et sièges (78) → 2 · Différencier (206) → 3 · Détails (85).",
      "Niveau 2 : famille / grade, signes clés (1 à 3 cases de grille par tumeur), qui suis-je, pièges.",
      "Niveau 3 : autres cases de grille, sémiologie générale.",
      "Progrès : avancement par niveau.",
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-01',
    items: [
      "Première version : notes « Tumeurs sus-tentorielles » (16 p.) et « Tumeurs de la FCP » (8 p.).",
      "Trois couches dans l'ordre : Carte (liste par siège, où, famille / grade) → Indices (qui suis-je, pièges, sémiologie) → Grille (profil TDM / IRM, case par case).",
      "Onglet Carte : arbre des sièges et fiche de chaque tumeur, hors ligne.",
      "Listes : chaque élément est vérifié séparément (✓ / ✗), ordre libre.",
      "Révisions espacées FSRS, rappel visé 85 % ; objectif 15 / 30 / 40 / 50 cartes par jour ; « + 10 cartes » en fin de séance.",
      "Week-ends et jours fériés marocains sans cartes, avec « Réviser quand même ».",
    ],
  },
];
