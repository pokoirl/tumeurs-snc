// Jours fériés au Maroc (administrations), 2026–2030.
//
// Dates fixes : décret n° 2.77.169 modifié ; Fête de l'Unité (31 octobre) ajoutée par le décret n° 2.25.1140,
// première application le 31 octobre 2026.
//
// Fêtes religieuses (calendrier hégirien, 2 jours pour Aïd Al Fitr, Aïd Al Adha et Aïd Al Mawlid, 1 jour pour le 1er Moharram) :
// - 2026 : dates OFFICIELLES annoncées par le ministère des Habous et des Affaires islamiques
//   (Aïd Al Fitr ven. 20 mars ; Aïd Al Adha mer. 27 mai ; 1er Moharram 1448 mer. 17 juin ; Aïd Al Mawlid mar. 25 août).
// - 2027–2030 : PRÉVISIONS astronomiques (timeanddate.com, pages Maroc, « Tentative Date »). Le Maroc fixe la date à
//   l'observation du croissant : elle peut tomber un jour plus tôt ou plus tard (en 2026, l'Aïd Al Fitr prévu le samedi
//   est tombé le vendredi). Le 2e jour du Mawlid est déduit (lendemain du 1er jour).
// Après 2030 : seules les fêtes fixes sont connues ; l'app l'affiche.

const FIXED = [
  ['01-01', "Nouvel An"],
  ['01-11', "Manifeste de l'Indépendance"],
  ['01-14', "Nouvel An amazigh"],
  ['05-01', "Fête du Travail"],
  ['07-30', "Fête du Trône"],
  ['08-14', "Oued Ed-Dahab"],
  ['08-20', "Révolution du Roi et du Peuple"],
  ['08-21', "Fête de la Jeunesse"],
  ['10-31', "Fête de l'Unité"],
  ['11-06', "Marche verte"],
  ['11-18', "Fête de l'Indépendance"],
];

// [date, nom, officielle ?]
const LUNAR = {
  2026: [['2026-03-20', 'Aïd Al Fitr', 1], ['2026-03-21', 'Aïd Al Fitr (2e jour)', 1],
         ['2026-05-27', 'Aïd Al Adha', 1], ['2026-05-28', 'Aïd Al Adha (2e jour)', 1],
         ['2026-06-17', '1er Moharram', 1],
         ['2026-08-25', 'Aïd Al Mawlid', 1], ['2026-08-26', 'Aïd Al Mawlid (2e jour)', 1]],
  2027: [['2027-03-10', 'Aïd Al Fitr', 0], ['2027-03-11', 'Aïd Al Fitr (2e jour)', 0],
         ['2027-05-17', 'Aïd Al Adha', 0], ['2027-05-18', 'Aïd Al Adha (2e jour)', 0],
         ['2027-06-06', '1er Moharram', 0],
         ['2027-08-15', 'Aïd Al Mawlid', 0], ['2027-08-16', 'Aïd Al Mawlid (2e jour)', 0]],
  2028: [['2028-02-27', 'Aïd Al Fitr', 0], ['2028-02-28', 'Aïd Al Fitr (2e jour)', 0],
         ['2028-05-05', 'Aïd Al Adha', 0], ['2028-05-06', 'Aïd Al Adha (2e jour)', 0],
         ['2028-05-25', '1er Moharram', 0],
         ['2028-08-03', 'Aïd Al Mawlid', 0], ['2028-08-04', 'Aïd Al Mawlid (2e jour)', 0]],
  2029: [['2029-02-15', 'Aïd Al Fitr', 0], ['2029-02-16', 'Aïd Al Fitr (2e jour)', 0],
         ['2029-04-24', 'Aïd Al Adha', 0], ['2029-04-25', 'Aïd Al Adha (2e jour)', 0],
         ['2029-05-15', '1er Moharram', 0],
         ['2029-07-24', 'Aïd Al Mawlid', 0], ['2029-07-25', 'Aïd Al Mawlid (2e jour)', 0]],
  2030: [['2030-02-05', 'Aïd Al Fitr', 0], ['2030-02-06', 'Aïd Al Fitr (2e jour)', 0],
         ['2030-04-13', 'Aïd Al Adha', 0], ['2030-04-14', 'Aïd Al Adha (2e jour)', 0],
         ['2030-05-04', '1er Moharram', 0],
         ['2030-07-13', 'Aïd Al Mawlid', 0], ['2030-07-14', 'Aïd Al Mawlid (2e jour)', 0]],
};
export const LAST_LUNAR_YEAR = 2030;

export function holidaysOfYear(y) {
  const list = FIXED.map(([md, nom]) => ({ date: `${y}-${md}`, nom, statut: 'fixe' }));
  for (const [date, nom, off] of LUNAR[y] || []) list.push({ date, nom, statut: off ? 'officielle' : 'prévision' });
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

const cache = {};
export function holidayOn(date) {
  const y = +date.slice(0, 4);
  if (!cache[y]) cache[y] = Object.fromEntries(holidaysOfYear(y).map(h => [h.date, h]));
  return cache[y][date] || null;
}

// --- Dates locales au format AAAA-MM-JJ ---
export function today() {
  const d = new Date();
  return fmt(d);
}
export function fmt(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function parse(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export function addDays(s, n) {
  const d = parse(s); d.setDate(d.getDate() + n); return fmt(d);
}
export function daysBetween(a, b) {
  return Math.round((parse(b) - parse(a)) / 86400000);
}

// overrides : { 'AAAA-MM-JJ': 'travail' | 'ferie' } (corrections faites dans l'app)
export function offReason(date, overrides = {}) {
  const o = overrides[date];
  if (o === 'travail') return null;
  if (o === 'ferie') return 'Jour férié (ajouté)';
  const wd = parse(date).getDay();
  if (wd === 6) return 'Samedi';
  if (wd === 0) return 'Dimanche';
  const h = holidayOn(date);
  return h ? h.nom + (h.statut === 'prévision' ? ' (date prévue)' : '') : null;
}

export function nextWorkday(date, overrides) {
  let d = date;
  while (offReason(d, overrides)) d = addDays(d, 1);
  return d;
}
