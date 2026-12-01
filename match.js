// Vérification des réponses tapées.
// Règles : accents, casse, espaces et ordre des mots ignorés ; – = - ; ≤ = <= ; ≥ = >= ; virgule décimale = point.
// Tolérance aux fautes de frappe : 0 pour les mots ≤ 3 lettres, 1 pour 4–7, 2 pour ≥ 8. Les nombres et symboles doivent être exacts.
// Les petits mots de liaison sont ignorés ; « pas », « non », « sans » ne le sont jamais.

const STOP = new Set(['de', 'du', 'la', 'le', 'les', 'l', 'd', 'et', 'à', 'au', 'aux', 'un', 'une', 'des',
  'en', 'par', 'pour', 'sur', 'avec', 'puis', 'ou', 'si', 'qu', 'que', 'est', 'sont', 'dans']);

// Synonymes appliqués des deux côtés (réponse et clé)
const SYN = { scanner: 'tdm', tomodensitometrie: 'tdm', angioscanner: 'angio tdm', echographie: 'echo',
  augmente: 'haut', augmentee: 'haut', augmentation: 'haut', eleve: 'haut', elevee: 'haut', hausse: 'haut',
  diminue: 'bas', diminuee: 'bas', diminution: 'bas', abaisse: 'bas', basse: 'bas',
  absence: 'absent', absente: 'absent', aucune: 'aucun', sans: 'pas', non: 'pas',
  rehausse: 'rehaussement', rehaussee: 'rehaussement', prise: 'pdc', contraste: 'pdc',
  lcs: 'lcr', oedeme: 'edeme', œdeme: 'edeme' };

function stripAccents(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function baseClean(s) {
  return String(s).toLowerCase()
    .replace(/[–—−]/g, '-')       // – — − → -
    .replace(/↑/g, ' haut ').replace(/↓/g, ' bas ').replace(/[ø∅]/g, ' pas ').replace(/œ/g, 'oe')
    .replace(/≤/g, '<=').replace(/≥/g, '>=')
    .replace(/(\d),(\d)/g, '$1.$2')              // 0,5 → 0.5
    .replace(/[’']/g, ' ')                       // l'artère → l artère
    .replace(/(<=|>=|[<>=%+])/g, ' $1 ')         // symboles = mots à part
    .replace(/(\d)([a-zà-ÿ])/g, '$1 $2')            // 4mm → 4 mm
    .replace(/-/g, ' ');                         // 6-12 → 6 12 ; intra-mammaire → intra mammaire
}

export function tokens(s) {
  const out = [];
  for (let t of baseClean(s).split(/[^0-9a-zà-ÿœæ<>=+%.\/]+/i)) {
    t = t.replace(/^[.\/]+|[.\/]+$/g, '');
    if (!t || STOP.has(t)) continue;
    t = stripAccents(t);
    if (SYN[t]) out.push(...SYN[t].split(' ')); else out.push(t);
  }
  return out;
}

function dl(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}

function tol(w) {
  if (/[0-9<>=%+]/.test(w) || w.length <= 3) return 0;
  return w.length <= 7 ? 1 : 2;
}

function wordFound(k, ans) {
  const t = tol(k);
  for (let i = 0; i < ans.length; i++) {
    if (dl(k, ans[i]) <= t) return true;
    if (k.length >= 4 && !/[0-9]/.test(k) && ans[i].startsWith(k)) return true; // « kyst » = « kystique »
    if (i + 1 < ans.length && dl(k, ans[i] + ans[i + 1]) <= t) return true; // « intra mammaire » = « intramammaire »
  }
  return false;
}

// Un terme est trouvé si chacun de ses mots est dans la réponse (ordre libre).
export function termFound(term, answer) {
  const ans = tokens(answer);
  const kw = tokens(term);
  if (!kw.length) return false;
  return kw.every(k => wordFound(k, ans));
}

// Tous les termes exigés, ordre libre.
export function checkTerms(terms, answer) {
  return terms.length > 0 && terms.every(t => termFound(t, answer));
}

// Codes (grade, classe, stade…) : exacts, sans tenir compte de la casse, des espaces, tirets et points.
function codeNorm(s) {
  return stripAccents(baseClean(s)).replace(/[\s.\-]/g, '');
}
export function checkCode(codes, answer) {
  const a = codeNorm(answer);
  if (!a) return false;
  for (const c of codes) {
    if (codeNorm(c) === a) return true;
    // Codes longs (noms d'entités : « Cystadénome séreux ») : mêmes règles que les termes
    if (/\s/.test(String(c).trim()) && codeNorm(c).length > 6 && termFound(c, answer)) return true;
  }
  return false;
}

// Clé à alternatives : « a|b » = a ou b
export function keyFound(key, answer) {
  return String(key).split('|').some(alt => alt.trim() && termFound(alt, answer));
}
