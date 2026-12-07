# Rubik's Cube solver

A two-phase (Kociemba) solver for make.fun's "Build the best Rubik's Cube
solver" bounty. One program, `main.ts`, answers a set of 10 scrambled cubes:
it reads `cube.txt` (a 54-letter facelet string) from each instance directory
and writes the move string that solves it to `solution.txt`.

## How it works

- `bot/cube.mjs` — the cubie model: face turns, facelet strings.
- `bot/coords.mjs` — coordinates: corner twist, edge flip, slice edges,
  corner/edge order, parity.
- `bot/tables.mjs` — move tables and pruning tables, all built at run time
  by breadth-first search. Nothing is shipped as lookup data.
- `bot/search.mjs` — the two-phase search: phase 1 to the subgroup
  `<U, D, R2, F2, L2, B2>`, phase 2 inside it, iterative deepening on total
  length.
- `bot/solver.mjs` — per-cube orchestration: a safety pass takes the first
  solution of at most 22 moves, then an improvement pass keeps searching
  for shorter ones.

The search budgets by nodes searched, never by the clock, so two runs write
the same bytes. On the practice set it scores 653,831 of 1,000,000 (the
house two-phase baseline scores 564,967), in about 9 seconds of the 60
second budget.

## Run it

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22 or later, no dependencies, no install step.
