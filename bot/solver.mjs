// Orchestration: how one cube is answered, and with what budget.
//
// Every cube is answered twice over. First a safety pass takes the first
// solution of at most 22 moves, the way the house baseline answers — that
// always lands, so no cube is ever left unanswered. Then an improvement
// pass keeps searching the same cube for shorter ones until its node
// budget is spent, and only a strictly shorter answer replaces the first.
// Both passes budget by nodes searched, never by the clock, so the two
// executions the grader runs write the same bytes.

import { Cube, moveName } from './cube.mjs';
import { coordsOf } from './tables.mjs';
import { solveCube } from './search.mjs';

/** Nodes the safety pass may spend (a first solution usually costs far less). */
export const SAFETY_NODES = 20000000;
/** Nodes the improvement pass may spend on one cube. */
export const IMPROVE_NODES = 10000000;

/** The move numbers that solve one facelet string (never null: the safety
 *  pass always lands, and an empty answer is the last resort). */
export function solveOne(T, facelets) {
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) return [];
  const c0 = coordsOf(cube);
  const safe = solveCube(T, c0, { maxLength: 22, first: true, nodes: SAFETY_NODES });
  let best = safe.moves;
  const better = solveCube(T, c0, { maxLength: 22, nodes: IMPROVE_NODES });
  if (better.moves !== null && (best === null || better.moves.length < best.length)) best = better.moves;
  return best ?? [];
}

/** The move string for one facelet string, ready for solution.txt. */
export function solveString(T, facelets) {
  return solveOne(T, facelets).map(moveName).join(' ') + '\n';
}
