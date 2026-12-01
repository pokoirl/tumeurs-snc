import { VERSION, CHANGES } from './version.js';
import { kvGet, kvSet, stateAll, statePut, stateReplaceAll, askPersist } from './db.js';
import { keyFound } from './match.js';
import { buildPlan, gradeCard, nextCardId } from './scheduler.js';
import { today, offReason, holidaysOfYear, LAST_LUNAR_YEAR, addDays, parse } from './holidays.js';

const GOALS = [15, 30, 40, 50];
const APP = 'tumeurs-snc';
const $ = s => document.querySelector(s);
const main = () => $('#main');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const S = {
  book: null, cards: [], byId: {}, states: {}, settings: { goal: 30 },
  overrides: {}, plan: null, tab: 'reviser', answer: null, open: {},
};

// ---------- démarrage ----------
async function init() {
  S.book = await kvGet('book');
  S.settings = { goal: 30, ...(await kvGet('settings')) };
  S.overrides = (await kvGet('overrides')) || {};
  S.recite = (await kvGet('recite')) || {};
  for (const st of await stateAll()) S.states[st.id] = st;
  if (S.book) indexCards();
  const bookMsgs = await loadBundled();
  document.querySelectorAll('nav button').forEach(b => b.onclick = () => go(b.dataset.tab));
  $('#ver').textContent = 'v' + VERSION;
  const seen = await kvGet('seenVersion');
  if (seen !== VERSION || bookMsgs.length) { await kvSet('seenVersion', VERSION); showChanges(seen === VERSION ? VERSION : seen, false, bookMsgs); }
  registerSW();
  go('reviser');
}

function indexCards() {
  S.cards = [...S.book.cartes].sort((a, b) => a.order - b.order);
  S.byId = Object.fromEntries(S.cards.map(c => [c.id, c]));
}

function go(tab) {
  S.tab = tab;
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  ({ reviser: viewReview, carte: viewMap, progres: viewProgress, reglages: viewSettings })[tab]();
  window.scrollTo(0, 0);
}

// ---------- Réviser ----------
async function ensurePlan() {
  const d = today();
  let plan = await kvGet('plan');
  if (!plan || plan.date !== d) {
    plan = buildPlan(S.cards, S.states, d, S.settings.goal);
    await kvSet('plan', plan);
  }
  plan.queue = plan.queue.filter(id => S.byId[id]);
  plan.relearn = plan.relearn.filter(id => S.byId[id]);
  S.plan = plan;
}

async function viewReview() {
  if (!S.book) return viewImportFirst();
  const d = today();
  const off = offReason(d, S.overrides);
  const head = `<div class="date">${dateLong(d)}</div>`;
  if (off) {
    const isHoliday = !/^(Samedi|Dimanche)$/.test(off);
    main().innerHTML = `${head}<div class="panel center"><div class="big">Pas de cartes aujourd'hui</div><p>${esc(off)}</p>
      <button class="sec" id="notoff">Réviser quand même</button></div>${lunarWarning(d)}`;
    $('#notoff').onclick = async () => { S.overrides[d] = 'travail'; await kvSet('overrides', S.overrides); go('reviser'); };
    return;
  }
  await ensurePlan();
  if (S.answer && S.answer.id) return renderAnswer();
  const id = nextCardId(S.plan);
  if (!id) return viewDone(head);
  renderQuestion(S.byId[id], head);
}

function counter() {
  const n = S.plan.queue.length, done = S.plan.queue.filter(id => S.plan.done[id]).length;
  const extra = S.plan.relearn.length ? ` · ${S.plan.relearn.length} à reprendre` : '';
  return `<div class="count"><div class="bar"><i style="width:${n ? done / n * 100 : 100}%"></i></div><span>${done} / ${n}${extra}</span></div>`;
}

const coucheClass = c => 'c' + (c.match(/\d/) || ['x'])[0];
const coucheShort = c => c.split(' · ')[0];
function ctxLine(c) {
  const cours = c.cours === 'FCP' ? 'FCP' : 'Sus-tentoriel';
  return `<div class="ctx"><span class="tier ${coucheClass(c.couche)}">${esc(coucheShort(c.couche))}</span><b>${esc(c.type)}</b> · ${cours}</div>`;
}

function promptHtml(c, answered = false) {
  const lines = c.prompt.map(p => `<div class="pl">${esc(p)}</div>`).join('');
  const isRepeat = !answered && S.plan.done[c.id] === 'ko';
  const isNew = !answered && S.plan.isNew && S.plan.isNew[c.id] && !isRepeat;
  const n = c.kind === 'list' && !c.hidekeys ? ` <span class="muted">(${c.items.length})</span>` : '';
  return `${ctxLine(c)}<div class="q">${lines}${c.ask ? `<div class="ask">→ ${esc(c.ask)}${n}</div>` : ''}</div>
    ${isNew ? '<div class="newtag">Nouvelle carte</div>' : ''}${isRepeat ? '<div class="newtag">À reprendre</div>' : ''}`;
}

function renderQuestion(c, head) {
  const rows = c.kind === 'list' && c.items.length > 2 && !c.hidekeys ? 4 : 2;
  main().innerHTML = `${head}${counter()}<div class="card">${promptHtml(c)}
    <textarea id="ans" rows="${rows}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Votre réponse${rows > 2 ? ' (dans n\'importe quel ordre)' : ''}"></textarea></div>
    <div class="actions"><button class="sec" id="idk">Je ne sais pas</button><button id="ok">Valider</button></div>`;
  const ta = $('#ans');
  ta.focus();
  ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && rows === 2) { e.preventDefault(); submit(c, ta.value); } };
  $('#ok').onclick = () => submit(c, ta.value);
  $('#idk').onclick = () => submit(c, '');
}

// Résultat détaillé : pour une liste, chaque élément trouvé ou non
function evaluate(c, text) {
  if (!text.trim()) return { ok: false, marks: c.kind === 'list' ? c.items.map(() => false) : [] };
  if (c.kind === 'name') return { ok: c.names.some(n => keyFound(n, text)), marks: [] };
  const marks = c.items.map(it => keyFound(it.key, text));
  return { ok: marks.every(Boolean), marks };
}

async function submit(c, text) {
  const { ok, marks } = evaluate(c, text);
  const p = S.plan;
  const repeat = p.done[c.id] === 'ko';
  if (!repeat) {
    p.prev[c.id] = S.states[c.id] || null;
    const st = gradeCard(c.id, S.states[c.id], ok, p.date, S.overrides);
    S.states[c.id] = st; await statePut(st);
    p.done[c.id] = ok ? 'ok' : 'ko';
    if (!ok) p.relearn.push(c.id);
  } else {
    p.relearn = p.relearn.filter(x => x !== c.id);
    if (!ok) p.relearn.push(c.id);
  }
  await kvSet('plan', p);
  S.answer = { id: c.id, text, ok, marks, repeat };
  renderAnswer();
}

function renderAnswer() {
  const a = S.answer, c = S.byId[a.id];
  let exp;
  if (c.kind === 'list' && !c.hidekeys) {
    exp = `<ul class="marks">${c.items.map((it, i) => `<li class="${a.marks[i] ? 'y' : 'n'}">${a.marks[i] ? '✓' : '✗'} ${esc(it.label)}</li>`).join('')}</ul>`;
  } else {
    exp = c.expected.map(e => `<div class="pl">${esc(e)}</div>`).join('');
    if (c.kind === 'list' && c.hidekeys) {
      exp += `<div class="keys">Éléments exigés : ${c.items.map((it, i) => `<span class="${a.marks[i] ? 'y' : 'n'}">${a.marks[i] ? '✓' : '✗'} ${esc(it.label.split('|').join(' / '))}</span>`).join('')}</div>`;
    }
  }
  const found = c.kind === 'list' && !a.ok && a.marks.some(Boolean) ? ` (${a.marks.filter(Boolean).length} / ${c.items.length})` : '';
  main().innerHTML = `<div class="date">${dateLong(today())}</div>${counter()}<div class="card">${promptHtml(c, true)}
    <div class="verdict ${a.ok ? 'good' : 'bad'}">${a.ok ? 'Juste' : 'Faux' + found}</div>
    ${a.text.trim() ? `<div class="yours"><b>Votre réponse</b> ${esc(a.text)}</div>` : ''}
    <div class="exp"><div class="lbl">Réponse attendue</div>${exp}</div></div>
    <div class="actions col">
      ${c.fiche ? `<button class="sec" id="fiche">Voir la fiche</button>` : c.siege ? `<button class="sec" id="fiche">Voir dans le plan</button>` : ''}
      ${a.ok ? '' : `<button class="sec" id="override">J'avais juste</button>`}
      <button id="next">Suivant</button></div>`;
  if (c.fiche) $('#fiche').onclick = () => openFiche(c.fiche);
  else if (c.siege) $('#fiche').onclick = () => openSiege(c.siege);
  if (!a.ok) $('#override').onclick = () => overrideAnswer();
  $('#next').onclick = () => { S.answer = null; go('reviser'); };
}

async function overrideAnswer() {
  const a = S.answer, p = S.plan;
  p.relearn = p.relearn.filter(x => x !== a.id);
  if (!a.repeat) {
    const st = gradeCard(a.id, p.prev[a.id], true, p.date, S.overrides);
    S.states[a.id] = st; await statePut(st);
    p.done[a.id] = 'ok';
  }
  await kvSet('plan', p);
  a.ok = true;
  renderAnswer();
}

function viewDone(head) {
  const p = S.plan;
  const n = p.queue.length, ok = p.queue.filter(id => p.done[id] === 'ok').length;
  main().innerHTML = `${head}<div class="panel center"><div class="big">Séance terminée</div>
    <p>${n ? `${ok} / ${n} justes du premier coup.` : 'Aucune carte prévue aujourd\'hui.'}</p>
    <p class="muted">Prochaine séance : ${nextWorkdayLabel()}</p>
    <button class="sec small" id="more">+ 10 cartes</button></div>
    <div class="panel"><button class="sec small" id="isoff">Aujourd'hui était férié (corriger)</button></div>`;
  $('#more').onclick = async () => {
    const keep = Object.fromEntries(p.queue.map(id => [id, p.done[id]]));
    const np = buildPlan(S.cards, stateWithout(keep), p.date, p.queue.length + 10, keep);
    np.relearn = p.relearn; np.prev = p.prev; np.isNew = { ...p.isNew, ...np.isNew };
    await kvSet('plan', np); go('reviser');
  };
  $('#isoff').onclick = async () => {
    if (!confirm("Marquer aujourd'hui comme férié ? Les cartes déjà faites restent faites.")) return;
    S.overrides[today()] = 'ferie'; await kvSet('overrides', S.overrides); go('reviser');
  };
}

function nextWorkdayLabel() {
  let d = addDays(today(), 1);
  while (offReason(d, S.overrides)) d = addDays(d, 1);
  return dateLong(d);
}

function lunarWarning(d) {
  return +d.slice(0, 4) > LAST_LUNAR_YEAR
    ? `<div class="panel warn">Les fêtes religieuses après ${LAST_LUNAR_YEAR} ne sont pas dans l'app : mettez-la à jour.</div>` : '';
}

// ---------- Fiche ----------
function overlay(title, bodyHtml) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="ovhead"><span>${esc(title)}</span><button>Fermer</button></div><div class="ovbody">${bodyHtml}</div>`;
  document.body.appendChild(ov);
  document.body.classList.add('noscroll');
  const close = () => { ov.remove(); if (!document.querySelector('.overlay')) document.body.classList.remove('noscroll'); };
  ov.querySelector('.ovhead button').onclick = close;
  return ov;
}
function openFiche(fid) {
  const h = S.book.fiches[fid];
  if (h) overlay('Fiche', h);
}
// ---------- Plan du cours (onglet Carte) ----------
const nodeOf = id => S.book.plan.find(x => x.id === id);
function nodeHtml(n, open = false) {
  const body = n.enfants.map(e => e.node ? nodeHtml(nodeOf(e.node))
    : `<div class="leaf">${e.fiche ? `<a data-f="${esc(e.id)}">${esc(e.nom)}</a>` : esc(e.nom)}</div>`).join('');
  const isOpen = open || S.open[n.id] ? ' open' : '';
  const fl = n.fiche ? ` <a class="fl" data-f="${esc(n.fiche)}">fiche</a>` : '';
  return `<details data-id="${n.id}"${isOpen}><summary>${esc(n.titre)}${fl}</summary><div class="dbody">${body}</div></details>`;
}
function bind(root) {
  root.querySelectorAll('details').forEach(d => d.ontoggle = () => { S.open[d.dataset.id] = d.open; });
  root.querySelectorAll('[data-f]').forEach(x => x.onclick = e => { e.preventDefault(); e.stopPropagation(); openFiche(x.dataset.f); });
}
function openSiege(nid) {
  const n = nodeOf(nid);
  if (!n) return;
  const ov = overlay(n.titre, nodeHtml(n, true));
  bind(ov);
}
function viewMap() {
  if (!S.book) return viewImportFirst();
  const all = [...S.book.tumeurs].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  main().innerHTML = `<h2>Plan du cours</h2>
    <div class="panel"><div class="lbl">Réciter</div>
      <select id="rsel">${reciteOptions()}</select>
      <button id="rgo" class="full">Réciter ce chapitre</button></div>
    <input id="q" type="search" placeholder="Rechercher une tumeur">
    <div id="hits"></div><div id="tree">${S.book.plan.filter(n => !n.parent).map(n => nodeHtml(n)).join('')}</div>`;
  bind($('#tree'));
  $('#rgo').onclick = () => viewRecite($('#rsel').value);
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  $('#q').oninput = e => {
    const q = norm(e.target.value.trim());
    $('#tree').style.display = q ? 'none' : '';
    $('#hits').innerHTML = q ? `<ul class="tlist">${all.filter(t => norm(t.nom).includes(q))
      .map(t => `<li><a data-f="${t.id}">${esc(t.nom)}</a></li>`).join('') || '<li class="muted">Aucun résultat</li>'}</ul>` : '';
    bind($('#hits'));
  };
}

// ---------- Réciter ----------
// Choix : chapitres et leurs sections (profondeur ≤ 2) ; dernier score affiché.
function depthOf(n) { let d = 0; while (n.parent) { n = nodeOf(n.parent); d++; } return d; }
function reciteOptions() {
  const last = S.recite || {};
  const out = [];
  const walk = (n, d) => {
    if (d <= 2 && n.enfants.length > 1) {
      const sc = last[n.id] ? ` — ${last[n.id].ok}/${last[n.id].n} le ${dateShort(last[n.id].date)}` : '';
      out.push(`<option value="${n.id}">${'\u00a0\u00a0'.repeat(d)}${esc(n.titre)}${sc}</option>`);
    }
    n.enfants.filter(e => e.node).forEach(e => walk(nodeOf(e.node), d + 1));
  };
  S.book.plan.filter(n => !n.parent).forEach(n => walk(n, 0));
  return out.join('');
}

function viewRecite(nid) {
  const n = nodeOf(nid);
  main().innerHTML = `<h2>Réciter</h2><div class="card"><div class="q">${esc(n.titre)}</div>
    <p class="muted small">Écrivez tout le plan : titres, sous-titres et tumeurs, dans l'ordre du cours. Une ligne par élément, ou à la suite.</p>
    <textarea id="rtx" rows="14" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="I. Tumeurs intra-axiales&#10;Gliomes : …"></textarea></div>
    <div class="actions"><button class="sec" id="rback">Retour</button><button id="rok">Corriger</button></div>`;
  $('#rtx').focus();
  $('#rback').onclick = () => go('carte');
  $('#rok').onclick = () => gradeRecite(n, $('#rtx').value);
}

async function gradeRecite(root, text) {
  let ok = 0, tot = 0;
  const mark = (label, key) => { const f = !!key && keyFound(key, text); tot++; if (f) ok++;
    return `<span class="${f ? 'y' : 'n'}">${f ? '✓' : '✗'} ${esc(label)}</span>`; };
  const render = (n, isRoot) => {
    const head = isRoot ? `<b>${esc(n.titre)}</b>` : mark(n.titre, n.cle);
    const kids = n.enfants.map(e => e.node ? render(nodeOf(e.node), false)
      : `<li class="lf">${mark(e.nom, e.cle)}${e.fiche ? ` <a class="fl" data-f="${esc(e.id)}">fiche</a>` : ''}</li>`).join('');
    return `<li class="nd">${head}<ul>${kids}</ul></li>`;
  };
  const tree = `<ul class="rtree">${render(root, true)}</ul>`;
  S.recite = S.recite || {};
  S.recite[root.id] = { ok, n: tot, date: today() };
  await kvSet('recite', S.recite);
  main().innerHTML = `<h2>Réciter</h2><div class="card"><div class="q">${esc(root.titre)}</div>
    <div class="verdict ${ok === tot ? 'good' : 'bad'}">${ok} / ${tot}</div>
    <p class="muted small">✗ = oublié. Un nom présent dans plusieurs sections (ex. méningiome) est compté partout dès qu'il est écrit une fois.</p>
    ${tree}</div>
    <div class="actions col"><button id="ragain">Recommencer</button><button class="sec" id="rback">Retour au plan</button></div>`;
  bind(main());
  $('#ragain').onclick = () => viewRecite(root.id);
  $('#rback').onclick = () => go('carte');
}

// ---------- Progrès ----------
async function viewProgress() {
  if (!S.book) return viewImportFirst();
  const d = today();
  const types = [...new Set(S.cards.map(c => c.couche + '|' + c.type))];
  const rows = types.map(k => {
    const [couche, type] = k.split('|');
    const cs = S.cards.filter(c => c.couche === couche && c.type === type);
    const seen = cs.filter(c => S.states[c.id]);
    const solid = seen.filter(c => S.states[c.id].S >= 21);
    const due = seen.filter(c => S.states[c.id].due <= d);
    return `<tr><td><span class="tier ${coucheClass(couche)}">${esc(coucheShort(couche))}</span> ${esc(type)}</td><td>${cs.length}</td><td>${seen.length}</td><td>${solid.length}</td><td>${due.length}</td></tr>`;
  }).join('');
  const total = S.cards.length, seen = S.cards.filter(c => S.states[c.id]).length;
  const fc = [];
  let day = d;
  while (fc.length < 10) {
    if (!offReason(day, S.overrides)) {
      const n = S.cards.filter(c => S.states[c.id] && S.states[c.id].due === day).length
        + (fc.length === 0 ? S.cards.filter(c => S.states[c.id] && S.states[c.id].due < day).length : 0);
      fc.push([day, n]);
    }
    day = addDays(day, 1);
  }
  const mx = Math.max(1, ...fc.map(x => x[1]));
  main().innerHTML = `<h2>Progrès</h2>
    <div class="panel"><div class="big">${seen} / ${total}</div><p class="muted">cartes déjà vues · livre ${esc(S.book.version)}</p>
    <p class="muted">${total - seen} nouvelles cartes restantes. Les nouvelles cartes viennent niveau par niveau.</p></div>
    <div class="panel">${S.book.couches.map(n => {
      const cs = S.cards.filter(c => c.couche === n), v = cs.filter(c => S.states[c.id]).length;
      return `<div class="lvl"><div><span class="tier ${coucheClass(n)}">${esc(coucheShort(n))}</span> ${esc(n.split(' · ')[1] || '')}</div>
        <div class="fc"><div class="bar"><i style="width:${cs.length ? v / cs.length * 100 : 0}%"></i></div><b>${v}/${cs.length}</b></div></div>`;
    }).join('')}</div>
    <div class="panel"><table class="t"><tr><th>Type</th><th>Cartes</th><th>Vues</th><th>Solides*</th><th>Dues</th></tr>${rows}</table>
    <p class="muted small">* intervalle de révision ≥ 3 semaines.</p></div>
    <div class="panel"><div class="lbl">Révisions prévues (10 prochains jours ouvrés)</div>
    ${fc.map(([dd, n]) => `<div class="fc"><span>${dateShort(dd)}</span><div class="bar"><i style="width:${n / mx * 100}%"></i></div><b>${n}</b></div>`).join('')}</div>`;
}

// ---------- Réglages ----------
async function viewSettings() {
  const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
  const y = +today().slice(0, 4);
  const hol = [y, y + 1].flatMap(holidaysOfYear).filter(h => h.date >= today() && parse(h.date).getDay() % 6 !== 0);
  main().innerHTML = `<h2>Réglages</h2>
    <div class="panel"><div class="lbl">Objectif quotidien (cartes)</div>
      <div class="seg">${GOALS.map(g => `<button data-g="${g}" class="${S.settings.goal === g ? 'on' : ''}">${g}</button>`).join('')}</div>
      <p class="muted small">Révisions dues d'abord, puis nouvelles cartes jusqu'à l'objectif.</p></div>
    <div class="panel"><div class="lbl">Livre</div>
      <p>${S.book ? `${esc(S.book.version)} · ${S.cards.length} cartes · ${S.book.cours.map(c => esc(c.titre)).join(', ')}` : 'Aucun livre chargé'}</p>
      <p class="muted small">Le livre est fourni avec l'app et se met à jour avec elle. Import manuel possible :</p>
      <label class="btn sec">Importer book.json<input id="imp" type="file" accept=".json,application/json" hidden></label>
      <div id="impmsg"></div></div>
    <div class="panel"><div class="lbl">Sauvegarde de la progression</div>
      <p class="muted small">La progression n'existe que sur ce téléphone. Exportez-la de temps en temps.
      Stockage protégé par Android : <b>${persisted ? 'oui' : 'non'}</b></p>
      <div class="actions col"><button class="sec" id="exp">Exporter la progression</button>
      <label class="btn sec">Importer une progression<input id="impP" type="file" accept=".json,application/json" hidden></label></div></div>
    <div class="panel"><div class="lbl">Prochains jours fériés (semaine)</div>
      ${hol.map(h => {
        const o = S.overrides[h.date];
        return `<div class="hol"><span>${dateShort(h.date)} · ${esc(h.nom)} <i class="muted">${h.statut}</i></span>
          <button class="tiny ${o === 'travail' ? 'on' : ''}" data-d="${h.date}">${o === 'travail' ? 'Travaillé' : 'Férié'}</button></div>`;
      }).join('')}
      <button class="sec small" id="todayoff">Aujourd'hui est férié</button></div>
    <div class="panel"><div class="lbl">Version</div><p>v${VERSION}</p><button class="sec" id="chg">Quoi de neuf</button></div>`;

  document.querySelectorAll('.seg button').forEach(b => b.onclick = async () => {
    S.settings.goal = +b.dataset.g; await kvSet('settings', S.settings);
    if (S.book && !offReason(today(), S.overrides)) {
      await ensurePlan();
      const keep = Object.fromEntries(S.plan.queue.filter(id => S.plan.done[id]).map(id => [id, S.plan.done[id]]));
      const np = buildPlan(S.cards, stateWithout(keep), today(), S.settings.goal, keep);
      np.relearn = S.plan.relearn; np.prev = S.plan.prev;
      await kvSet('plan', np);
    }
    viewSettings();
  });
  $('#imp').onchange = e => importFile(e.target.files[0]);
  $('#exp').onclick = exportProgress;
  $('#impP').onchange = e => importProgress(e.target.files[0]);
  $('#chg').onclick = () => showChanges(null, true);
  $('#todayoff').onclick = async () => {
    if (!confirm("Marquer aujourd'hui comme férié (pas de cartes) ?")) return;
    S.overrides[today()] = 'ferie'; await kvSet('overrides', S.overrides); go('reviser');
  };
  document.querySelectorAll('.hol button').forEach(b => b.onclick = async () => {
    const d = b.dataset.d;
    if (S.overrides[d] === 'travail') delete S.overrides[d]; else S.overrides[d] = 'travail';
    await kvSet('overrides', S.overrides); viewSettings();
  });
}

function stateWithout(keep) {
  const m = { ...S.states };
  for (const id of Object.keys(keep)) delete m[id];
  return m;
}

function viewImportFirst() {
  main().innerHTML = `<div class="panel"><div class="big">Livre non chargé</div>
    <p>Le livre se charge tout seul à la première ouverture avec internet. Ouvrez l'app une fois connecté.</p></div>`;
}

async function loadBundled() {
  try {
    const r = await fetch('book.json', { cache: 'no-cache' });
    if (!r.ok) return [];
    const data = await r.json();
    if (S.book && S.book.version === data.version) return [];
    const m = await applyBook(data);
    askPersist();
    return m ? [m] : [];
  } catch { return []; }
}

async function applyBook(data) {
  if (!data || !Array.isArray(data.cartes)) return "Fichier non conforme : ce n'est pas un livre de cette app.";
  const before = new Set(S.cards.map(c => c.id));
  const added = data.cartes.filter(c => !before.has(c.id)).length;
  const kept = data.cartes.filter(c => S.states[c.id]).length;
  const old = S.book ? S.book.version : null;
  S.book = data; await kvSet('book', data); indexCards();
  const plan = await kvGet('plan');
  if (plan) { plan.queue = plan.queue.filter(id => S.byId[id]); await kvSet('plan', plan); }
  return old
    ? `Livre mis à jour (${esc(old)} → ${esc(data.version)}) : ${data.cartes.length} cartes, ${added} nouvelles. Progression conservée sur ${kept} cartes.`
    : `Livre ${esc(data.version)} chargé : ${data.cartes.length} cartes.`;
}

async function importFile(file) {
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { return alert('Fichier illisible.'); }
  const m = await applyBook(data);
  viewSettings().then(() => { $('#impmsg').innerHTML = `<p>${m}</p>`; });
}

async function exportProgress() {
  const data = { app: APP, version: VERSION, date: today(), settings: S.settings, overrides: S.overrides,
    plan: await kvGet('plan'), states: Object.values(S.states) };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${APP}-progression-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function importProgress(file) {
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { return alert('Fichier illisible.'); }
  if (data.app !== APP || !Array.isArray(data.states)) return alert("Ce n'est pas une sauvegarde de cette app.");
  if (!confirm(`Remplacer la progression actuelle par celle du ${data.date} (${data.states.length} cartes vues) ?`)) return;
  await stateReplaceAll(data.states);
  S.states = Object.fromEntries(data.states.map(s => [s.id, s]));
  S.settings = { goal: 30, ...data.settings }; await kvSet('settings', S.settings);
  S.overrides = data.overrides || {}; await kvSet('overrides', S.overrides);
  await kvSet('plan', data.plan && data.plan.date === today() ? data.plan : null);
  alert('Progression importée.');
  viewSettings();
}

// ---------- Quoi de neuf ----------
function showChanges(prev, all = false, extra = []) {
  const list = all || !prev ? CHANGES : CHANGES.filter(c => cmp(c.version, prev) > 0);
  const ov = document.createElement('div');
  ov.className = 'overlay modal';
  ov.innerHTML = `<div class="ovbody"><h2>Quoi de neuf · v${VERSION}</h2>${extra.map(m => `<p><b>${m}</b></p>`).join('')}${list.map(c =>
    `<div class="lbl">v${c.version} · ${c.date}</div><ul>${c.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')}</div>
    <button class="ovclose">OK</button>`;
  document.body.appendChild(ov);
  ov.querySelector('.ovclose').onclick = () => ov.remove();
}
const cmp = (a, b) => { const x = a.split('.').map(Number), y = (b || '0').split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };

// ---------- dates ----------
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function dateLong(s) { const d = parse(s); return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`; }
const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
function dateShort(s) { const d = parse(s); return `${JOURS[d.getDay()].slice(0, 3)}. ${d.getDate()} ${MOIS_C[d.getMonth()]}`; }

// ---------- mises à jour de l'app ----------
let wantReload = false;
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          const b = document.createElement('div');
          b.className = 'update';
          b.innerHTML = 'Nouvelle version disponible <button>Recharger</button>';
          b.querySelector('button').onclick = () => { wantReload = true; nw.postMessage('skip'); };
          document.body.appendChild(b);
        }
      });
    });
    reg.update();
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (wantReload) { wantReload = false; location.reload(); } });
}

init();
