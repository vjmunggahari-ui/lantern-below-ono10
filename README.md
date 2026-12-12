# 🏮 Lantern Below

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/vjmunggahari-ui/lantern-below-ono10/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/vjmunggahari-ui/lantern-below-ono10/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**The hill swallowed the sun. You kept the last lantern.**

An original maze game that plays offline in a desktop browser from static files.
The maze starts dark — your lantern reveals it, and **the map on the right fills in
everywhere you walk**. Find the brass key, gather embers from the dead ends, and open
the Sun Gate. Every run is **timed** and every step is **counted**, against the shortest
path the maze allows.

## Play

Open `game/index.html` in Chrome, or serve the folder:

```sh
node serve.ts   # then http://localhost:8080
```

- **WASD / arrow keys** — walk
- **Click** any revealed floor — pathfind there
- **H** — hint trail to the key (then the gate) · **R** — new maze
- **1 / 2 / 3** — depth: Shallows 17×13, Deepwood 23×17, The Hollow 29×21
- **M** — mute

Win a depth and Enter descends to the next level: bigger dark, more embers, same lantern.
Best score per depth is kept in your browser.

## How it works

- `game/src/maze.js` — recursive-backtracker generation, then braiding (loops, so there
  is more than one right answer), BFS solver, farthest-cell exit placement, dead-end
  ember scatter.
- `game/src/main.js` — canvas renderer: stone walls with lit edges, lantern glow,
  fog-of-war reveal, walked trail, particles, the filling minimap, HUD, title/win.
- `game/src/audio.js` — WebAudio synth (steps, chimes, gate arpeggio). No audio files.
- `game/src/random.js` — seeded RNG, so every maze and screenshot is reproducible.
- `main.ts` hands the game in: copies `game/` + `screenshots/` to `/output` and writes
  `dossier.json` with the vendored `vendor/makefun-game.ts`.

No network, no libraries, no build step. MIT licensed.
