// Two-phase Rubik's Cube solver. For every cube in the input set it writes
// the shortest solution a node-budgeted two-phase search finds: a safety
// pass takes the first solution of at most 22 moves, then an improvement
// pass keeps searching that cube for shorter ones. The search budgets by
// nodes, never by the clock, so two runs write the same bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildTables } from './bot/tables.mjs';
import { solveString } from './bot/solver.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const T = buildTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), solveString(T, facelets));
}
