// Séance du jour et calcul des prochaines échéances.
// Objectif quotidien = nombre total de cartes (révisions + nouvelles).
// 1. Révisions dues d'abord (les plus en retard en premier), dans la limite de l'objectif.
// 2. Les nouvelles cartes complètent l'objectif, dans l'ordre : Radio → Écho → TDM → IRM, puis ordre du livre.
// 3. Révisions en trop : reportées au jour ouvré suivant (elles restent dues).
// 4. Une carte fausse revient en fin de séance jusqu'à ce qu'elle soit juste (non comptée dans l'objectif).
// 5. Une échéance qui tombe un samedi, un dimanche ou un jour férié passe au jour ouvré suivant.

import { review, intervalDays } from './fsrs.js';
import { addDays, daysBetween, nextWorkday } from './holidays.js';

export function buildPlan(cards, stateMap, date, goal, keepDone = {}) {
  const doneIds = Object.keys(keepDone);
  const left = Math.max(0, goal - doneIds.length);
  const due = cards.filter(c => stateMap[c.id] && stateMap[c.id].due <= date && !keepDone[c.id])
    .sort((a, b) => stateMap[a.id].due.localeCompare(stateMap[b.id].due) || a.order - b.order);
  const reviews = due.slice(0, left);
  const fresh = cards.filter(c => !stateMap[c.id] && !keepDone[c.id]).slice(0, left - reviews.length);
  return {
    date, goal,
    queue: [...doneIds, ...reviews.map(c => c.id), ...fresh.map(c => c.id)],
    done: { ...keepDone },
    relearn: [],
    prev: {},
    isNew: Object.fromEntries(fresh.map(c => [c.id, true])),
  };
}

// Applique une note. Retourne le nouvel état de la carte.
export function gradeCard(id, prevState, correct, date, overrides) {
  const days = prevState ? daysBetween(prevState.last, date) : 0;
  const s = review(prevState, correct ? 3 : 1, days);
  const due = nextWorkday(addDays(date, intervalDays(s.S)), overrides);
  return { id, ...s, last: date, due };
}

export function nextCardId(plan) {
  const q = plan.queue.find(id => !plan.done[id]);
  if (q) return q;
  return plan.relearn[0] || null;
}
