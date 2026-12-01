// FSRS-4.5 (paramètres par défaut publiés), rappel visé 85 %.
// Deux notes seulement : 1 = À revoir (faux), 3 = Bien (juste ou « j'avais juste »).

const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367,
  1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
export const RETENTION = 0.85;
const DECAY = -0.5;
const FACTOR = 19 / 81;

const clampD = d => Math.min(10, Math.max(1, d));
const D0 = g => clampD(W[4] - (g - 3) * W[5]);

export function retrievability(days, S) {
  return Math.pow(1 + FACTOR * days / S, DECAY);
}

export function intervalDays(S) {
  const i = S / FACTOR * (Math.pow(RETENTION, 1 / DECAY) - 1);
  return Math.max(1, Math.round(i));
}

// state : { S, D, reps, lapses, last } ou null pour une carte nouvelle ; days = jours depuis la dernière révision
export function review(state, grade, days) {
  if (!state) return { S: W[grade - 1], D: D0(grade), reps: 1, lapses: grade === 1 ? 1 : 0 };
  const { S, D } = state;
  const R = retrievability(Math.max(0, days), S);
  let S2;
  if (grade === 1) {
    S2 = Math.min(S, W[11] * Math.pow(D, -W[12]) * (Math.pow(S + 1, W[13]) - 1) * Math.exp(W[14] * (1 - R)));
  } else {
    S2 = S * (Math.exp(W[8]) * (11 - D) * Math.pow(S, -W[9]) * (Math.exp(W[10] * (1 - R)) - 1) + 1);
  }
  const D2 = clampD(W[7] * D0(3) + (1 - W[7]) * (D - W[6] * (grade - 3)));
  return { S: S2, D: D2, reps: (state.reps || 0) + 1, lapses: (state.lapses || 0) + (grade === 1 ? 1 : 0) };
}
