// The search: Herbert Kociemba's two-phase algorithm, as an iterative
// deepening search over move counts, budgeted by nodes searched (never by
// the clock, so two runs answer identically).
//
// Phase 1 walks the cube to the subgroup <U, D, R2, F2, L2, B2> — corners
// and edges oriented, middle-slice edges on the slice — guided by the
// (slice, twist) and (slice, flip) pruning tables. Phase 2 finishes inside
// that subgroup, guided by the (order, slice order, parity) tables. The
// outer loop tries ever deeper phase-1 depths; for each, phase 2 is tried
// from its own lower bound up. With `first` the search stops at its first
// solution; otherwise it keeps going for shorter ones until its node budget
// is spent, and answers the shortest it found.

import { IN_MOVES2, NEXT1, NEXT2, N_SLICE, N_SLICE2, PARITY_MOVE } from './tables.mjs';

/**
 * Search one cube's coordinates. Returns { moves, nodes }: moves is the
 * shortest solution found (an array of move numbers, null when none fits
 * maxLength inside the budget) and nodes the search nodes spent.
 */
export function solveCube(T, c0, { maxLength = 22, nodes = Infinity, first = false } = {}) {
  const dist1 = (flip, twist, slice) =>
    Math.max(T.sliceFlip[flip * N_SLICE + slice], T.sliceTwist[twist * N_SLICE + slice]);
  const dist2 = (urtodf, urftodlf, frtobr, parity) =>
    Math.max(
      T.sliceURtoDFParity[(urtodf * N_SLICE2 + frtobr) * 2 + parity],
      T.sliceURFtoDLFParity[(urftodlf * N_SLICE2 + frtobr) * 2 + parity]
    );

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodes) { stop = true; return false; }
    if (togo === 0) return dist2(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1,
        T.urtodf[urtodf * 18 + m], T.urftodlf[urftodlf * 18 + m],
        T.frtobr[frtobr * 18 + m], PARITY_MOVE[parity * 18 + m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    // Replay the phase-1 path to the subgroup coordinates it lands on.
    let urftodlf = c0.urftodlf;
    let frtobr = c0.frtobr;
    let parity = c0.parity;
    let urtoul = c0.urtoul;
    let ubtodf = c0.ubtodf;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = T.urftodlf[urftodlf * 18 + m];
      frtobr = T.frtobr[frtobr * 18 + m];
      parity = PARITY_MOVE[parity * 18 + m];
      urtoul = T.urtoul[urtoul * 18 + m];
      ubtodf = T.ubtodf[ubtodf * 18 + m];
    }
    const urtodf = T.merge[urtoul * 336 + ubtodf];
    if (urtodf < 0) return;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(urtodf, urftodlf, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) { stop = true; return; }
    if (togo === 0) {
      // In the subgroup, and the last phase-1 move is not itself a
      // subgroup move (else the split point is arbitrary): try phase 2.
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1,
        T.flip[flip * 18 + m], T.twist[twist * 18 + m],
        T.slice[slice * 18 + m], (m / 3) | 0);
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) {
    phase1(0, d1, c0.flip, c0.twist, c0.slice, 6);
  }
  return { moves: best, nodes: Math.min(spent, nodes) };
}
