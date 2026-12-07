// Coordinates: small numbers that name a cube's state, one per aspect the
// two-phase search tracks. Two-phase splits the cube into a phase that fixes
// orientation and the middle slice, then a phase inside that subgroup.
//
//   twist    corner orientation, 0..2186 (3^7; the 8th corner is forced)
//   flip     edge orientation, 0..2047 (2^11; the 12th edge is forced)
//   frtobr   where the four middle-slice edges (FR FL BL BR) sit, and in
//            which order: 0..11879 = slice * 24 + order, slice 0..494.
//            Ranked from the far end, so slice 0 means the slice edges
//            are exactly on their own four spots (the solved slice).
//   urftodlf corner order of URF..DLF, 0..20159
//   urtodf   edge order of UR..DF, 0..20159
//
// A subset coordinate (frtobr, urftodlf, urtodf) is a combination index
// (which spots its cubies hold, colex ranked) times k! plus a permutation
// index (their order, Lehmer code). get/set are exact inverses.

function cnk(n, k) {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return Math.round(r);
}

function fact(n) {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/** A coordinate for the cubies start..end of the corners (corners=true) or
 *  the edges, as { size, get(cube), set(cube, index) }. Positions the subset
 *  does not hold read -1. With fromEnd, the combination is ranked from the
 *  far end, so index 0 is the subset sitting on its own home spots. */
export function subsetCoord(corners, start, end, fromEnd = false) {
  const n = corners ? 8 : 12;
  const k = end - start + 1;
  const kFact = fact(k);
  const name = corners ? 'cp' : 'ep';
  return {
    size: cnk(n, k) * kFact,
    get(cube) {
      const perm = cube[name];
      const our = new Array(k);
      let a = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = n - 1; j >= 0; j--) {
          if (perm[j] >= start && perm[j] <= end) {
            a += cnk(n - 1 - j, x + 1);
            our[k - 1 - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j < n; j++) {
          if (perm[j] >= start && perm[j] <= end) {
            a += cnk(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      // Lehmer code of `our` (in spot order) against start..end.
      let b = 0;
      const rest = [];
      for (let v = start; v <= end; v++) rest.push(v);
      for (let i = 0; i < k; i++) {
        const at = rest.indexOf(our[i]);
        b = b * (k - i) + at;
        rest.splice(at, 1);
      }
      return a * kFact + b;
    },
    set(cube, index) {
      const perm = cube[name];
      for (let i = 0; i < n; i++) perm[i] = -1;
      let b = index % kFact;
      let a = (index / kFact) | 0;
      // Unrank the permutation: factorial number system over start..end.
      const rest = [];
      for (let v = start; v <= end; v++) rest.push(v);
      const our = new Array(k);
      for (let i = 0; i < k; i++) {
        const f = fact(k - 1 - i);
        const at = (b / f) | 0;
        b %= f;
        our[i] = rest.splice(at, 1)[0];
      }
      if (fromEnd) {
        let x = k - 1;
        let placed = 0;
        for (let j = 0; j < n; j++) {
          const c = cnk(n - 1 - j, x + 1);
          if (a >= c) {
            perm[j] = our[placed];
            a -= c;
            x--;
            placed++;
          }
        }
      } else {
        const pos = new Array(k);
        for (let i = k - 1; i >= 0; i--) {
          let p = i;
          while (cnk(p + 1, i + 1) <= a) p++;
          pos[i] = p;
          a -= cnk(p, i + 1);
        }
        for (let i = 0; i < k; i++) perm[pos[i]] = our[i];
      }
      return cube;
    },
  };
}

export const COORD = {
  twist: {
    size: 2187,
    get(cube) {
      let v = 0;
      for (let i = 0; i < 7; i++) v = 3 * v + cube.co[i];
      return v;
    },
    set(cube, v) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) {
        const o = v % 3;
        v = (v / 3) | 0;
        cube.co[i] = o;
        parity += o;
      }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
  },
  flip: {
    size: 2048,
    get(cube) {
      let v = 0;
      for (let i = 0; i < 11; i++) v = 2 * v + cube.eo[i];
      return v;
    },
    set(cube, v) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) {
        const o = v % 2;
        v = (v / 2) | 0;
        cube.eo[i] = o;
        parity += o;
      }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
  },
  frtobr: subsetCoord(false, 8, 11, true),
  urftodlf: subsetCoord(true, 0, 5),
  urtodf: subsetCoord(false, 0, 5),
  // The two halves of urtodf, tracked through phase 1 and merged where the
  // cube reaches the subgroup: each holds three edges, 0..1319, and under
  // the subgroup both fall under 336 (56 combinations x 6 orders).
  urtoul: subsetCoord(false, 0, 2),
  ubtodf: subsetCoord(false, 3, 5),
};

/** Corner parity (0 even, 1 odd) of a cube. */
export function cornerParity(cube) {
  let s = 0;
  for (let i = 7; i >= 1; i--) {
    for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  }
  return s % 2;
}
