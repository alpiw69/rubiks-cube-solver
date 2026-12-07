// Tables: the move tables and pruning tables the two-phase search reads.
// All are built once at run time from the cube itself, by breadth-first
// search, so the entry ships no lookup data — only the code that grows it.
//
// Move tables: for each coordinate value and each of the 18 moves, the
// coordinate after that move.
// Pruning tables: for each pair of coordinates, the fewest moves that can
// bring both to zero (an admissible heuristic: never overestimates).
//   sliceTwist / sliceFlip: (slice, twist|flip) -> distance into phase 2's
//     subgroup, over all 18 moves.
//   sliceURFtoDLFParity / sliceURtoDFParity: (corner|edge order, slice
//     order, parity) -> distance to solved, over phase 2's 10 moves.

import { BASIC, Cube } from './cube.mjs';
import { COORD, cornerParity } from './coords.mjs';

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_FRTOBR = 11880;
export const N_SLICE = 495;
export const N_SLICE2 = 24;
export const N_URFTODLF = 20160;
export const N_URTODF = 20160;

/** Phase 2's moves: U U2 U' R2 F2 D D2 D' L2 B2. */
export const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
export const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

/** The moves allowed after a move of face `last` (6 = none): never the same
 *  face twice running, and opposite faces only in the order U D, R L, F B. */
function nextMoves(allowed) {
  const out = [];
  for (let last = 0; last <= 6; last++) {
    const list = [];
    for (const m of allowed) {
      const face = (m / 3) | 0;
      if (last === 6 || (face !== last && face !== last - 3)) list.push(m);
    }
    out.push(list);
  }
  return out;
}
export const NEXT1 = nextMoves(Array.from({ length: 18 }, (_, m) => m));
export const NEXT2 = nextMoves(MOVES2);

/** Corner parity after move m (a quarter turn flips it, a half turn not),
 *  as a table: PARITY_MOVE[parity * 18 + m]. */
export const PARITY_MOVE = new Uint8Array(36);
for (let p = 0; p < 2; p++) {
  for (let m = 0; m < 18; m++) PARITY_MOVE[p * 18 + m] = p ^ (m % 3 === 1 ? 0 : 1);
}

/** A move table for one coordinate: table[value * 18 + m] = value after m.
 *  `size` caps the values built: urtodf is only ever read inside the
 *  subgroup, where it stays under 20160, so only that many rows are built
 *  (its full range over every cube is 665280). */
function moveTable(coord, corners, size = coord.size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) {
    coord.set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        cube[apply](BASIC[j]);
        table[i * 18 + j * 3 + k] = coord.get(cube);
      }
      cube[apply](BASIC[j]); // fourth quarter turn restores the set state
    }
  }
  return table;
}

/** A pruning table by breadth-first search from 0: table[i] is the fewest
 *  moves from state i to state 0, following `next(i, m)`. */
function pruningTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const i = queue[head++];
    const d = table[i];
    for (let k = 0; k < moves.length; k++) {
      const j = next(i, moves[k]);
      if (table[j] === 255) {
        table[j] = d + 1;
        queue[tail++] = j;
      }
    }
  }
  return table;
}

/** Build every table once. */
export function buildTables() {
  const T = {};
  T.twist = moveTable(COORD.twist, true);
  T.flip = moveTable(COORD.flip, false);
  T.frtobr = moveTable(COORD.frtobr, false);
  T.urftodlf = moveTable(COORD.urftodlf, true);
  T.urtodf = moveTable(COORD.urtodf, false, N_URTODF);
  T.urtoul = moveTable(COORD.urtoul, false);
  T.ubtodf = moveTable(COORD.ubtodf, false);

  // Merge the two halves of the edge order where the cube reaches the
  // subgroup: merge[urtoul * 336 + ubtodf] is the urtodf there (-1 when the
  // two halves claim the same spot, which no real cube does).
  T.merge = new Int32Array(336 * 336);
  {
    const a = new Cube();
    const b = new Cube();
    for (let x = 0; x < 336; x++) {
      for (let y = 0; y < 336; y++) {
        COORD.urtoul.set(a, x);
        COORD.ubtodf.set(b, y);
        let v = 0;
        for (let i = 0; i < 8; i++) {
          if (a.ep[i] !== -1) {
            if (b.ep[i] !== -1) { v = -1; break; }
            b.ep[i] = a.ep[i];
          }
        }
        T.merge[x * 336 + y] = v === -1 ? -1 : COORD.urtodf.get(b);
      }
    }
  }

  // The slice coordinate's own move table: the slice after a move depends
  // only on the slice itself, so read it off the frtobr table at order 0.
  T.slice = new Int16Array(N_SLICE * 18);
  for (let s = 0; s < N_SLICE; s++) {
    for (let m = 0; m < 18; m++) {
      T.slice[s * 18 + m] = (T.frtobr[s * N_SLICE2 * 18 + m] / N_SLICE2) | 0;
    }
  }

  const all18 = Array.from({ length: 18 }, (_, m) => m);
  T.sliceTwist = pruningTable(N_SLICE * N_TWIST, all18, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return T.twist[twist * 18 + m] * N_SLICE + T.slice[slice * 18 + m];
  });
  T.sliceFlip = pruningTable(N_SLICE * N_FLIP, all18, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return T.flip[flip * 18 + m] * N_SLICE + T.slice[slice * 18 + m];
  });
  T.sliceURFtoDLFParity = pruningTable(N_SLICE2 * N_URFTODLF * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const t = (i / 2) | 0;
    const fr = t % N_SLICE2;
    const c = (t / N_SLICE2) | 0;
    return (T.urftodlf[c * 18 + m] * N_SLICE2 + T.frtobr[fr * 18 + m]) * 2 + PARITY_MOVE[parity * 18 + m];
  });
  T.sliceURtoDFParity = pruningTable(N_SLICE2 * N_URTODF * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const t = (i / 2) | 0;
    const fr = t % N_SLICE2;
    const c = (t / N_SLICE2) | 0;
    return (T.urtodf[c * 18 + m] * N_SLICE2 + T.frtobr[fr * 18 + m]) * 2 + PARITY_MOVE[parity * 18 + m];
  });
  return T;
}

/** The search coordinates of a cube, read once per cube. urtodf is not one
 *  of them: it is only defined inside the subgroup, and is merged there. */
export function coordsOf(cube) {
  const fr = COORD.frtobr.get(cube);
  return {
    flip: COORD.flip.get(cube),
    twist: COORD.twist.get(cube),
    slice: (fr / N_SLICE2) | 0,
    frtobr: fr,
    urftodlf: COORD.urftodlf.get(cube),
    urtoul: COORD.urtoul.get(cube),
    ubtodf: COORD.ubtodf.get(cube),
    parity: cornerParity(cube),
  };
}
