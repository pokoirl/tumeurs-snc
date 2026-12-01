# Tumeurs SNC — offline review app (PWA)

Built from Yassir's handwritten notes: « Tumeurs sus-tentorielles » (16 p.) and « Tumeurs FCP » (8 p.). Course content only (old WHO grades kept as in the course). Everything is cached on the phone: after the first opening with internet, it works fully offline.

## First setup
1. On github.com: New repository → name `tumeurs-snc` → Public → Create.
2. "uploading an existing file" → select all 17 files of this folder (no sub-folders) → Commit changes.
3. Settings → Pages → Source: Deploy from a branch → Branch `main`, folder `/ (root)` → Save. Wait 1–2 minutes.
4. On the phone, open https://pokoirl.github.io/tumeurs-snc/ in Chrome → ⋮ → « Ajouter à l'écran d'accueil ».
5. Open it once with internet. From then on it works offline.

## Updates (new courses, corrections)
Replace book.json (and any changed file) in the repo AND change the version in `version.js` (VERSION + CHANGES) and `sw.js` (VERSION). The phone shows « Nouvelle version disponible — Recharger », then « Quoi de neuf ».
Progress is kept per card ID (e.g. `G:FCP-MEDULLO:Diffusion`). IDs come from the tumour IDs in content.py: never rename an ID, only add.

## Source (in the repo, not used by the app)
`content.py` = all the content (tumours, sièges, grilles, indices, pièges, sémiologie), taken only from the notes.
`build.py` = turns it into book.json: `python3 build.py tumeurs-v2` (the argument is the book version).

## Cards
Three levels; new cards come level by level (level 2 only starts once level 1 is fully introduced):
1. Niveau 1 · Noms et sièges (99) — Plan du cours: one card per heading of the course plan (PLAN in content.py) → its sub-parts or tumours, introduced top-down (sus-tentoriel → intra-axial → gliomes → astrocytomes → grade I…), each item checked separately; then Où ? (tumour → sites).
2. Niveau 2 · Différencier (206), in this order — Famille / grade, Signe clé (the 1–3 profile boxes that identify each tumour, list SIGNATURE in content.py), Qui suis-je ? (clues → diagnosis; adenoma type, metastasis primaries, spectro peaks), Pièges (look-alike pairs).
3. Niveau 3 · Détails (85) — the other profile boxes (TDM, T1, T2/FLAIR, Diffusion, Rehaussement, Spectro, Perfusion, Autre) and the general semiology.
To move a box between levels 2 and 3, edit SIGNATURE in content.py and rebuild: card IDs don't change, so progress is kept.

## Réciter (Plan tab)
Pick a chapter or section (up to 2 levels deep), type its whole plan from memory, tap « Corriger »: the plan comes back with every heading and tumour marked ✓ / ✗, and the score is saved next to that chapter in the list. Not scheduled; use it as exam practice. A name that sits in several sections (e.g. méningiome) counts everywhere once written.

## Answer checking
Typed answers, any order. Accents, case and small words ignored; typos tolerated (1 for 4–7 letters, 2 for ≥ 8); word starts accepted (« kyst » = « kystique »).
↑ = haut/augmenté/élevé, ↓ = bas/diminué, Ø = pas/sans/absence. Each required item can have alternatives. « J'avais juste » overrides.

## Scheduling
Same engine as the classifications app: FSRS-4.5, 85 % recall target, daily goal 15/30/40/50, wrong cards come back at the end of the session. Weekends and Moroccan holidays have no cards, but « Réviser quand même » and « + 10 cartes » let you do more before the exam.
