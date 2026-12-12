// Maze generation + solving. Recursive-backtracker carve, then braid a few loops so the
// player has real route choices (a perfect maze has exactly one answer; loops make it a game).
import { makeRng, shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4 }, // N
  { dx: 1, dy: 0, bit: 2, opp: 8 },  // E
  { dx: 0, dy: 1, bit: 4, opp: 1 },  // S
  { dx: -1, dy: 0, bit: 8, opp: 2 }, // W
];

export function generateMaze(cols, rows, seed, braid = 0.12) {
  const rng = makeRng(seed);
  const walls = new Uint8Array(cols * rows).fill(15);
  const seen = new Uint8Array(cols * rows);
  const stack = [0];
  seen[0] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const cx = cur % cols, cy = (cur / cols) | 0;
    const options = [];
    for (const d of DIRS) {
      const nx = cx + d.dx, ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!seen[ny * cols + nx]) options.push(d);
    }
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rng() * options.length)];
    const nxt = (cy + d.dy) * cols + (cx + d.dx);
    walls[cur] &= ~d.bit;
    walls[nxt] &= ~d.opp;
    seen[nxt] = 1;
    stack.push(nxt);
  }
  // Braid: knock out extra walls to create loops and shortcuts.
  const extra = Math.floor(cols * rows * braid);
  for (let i = 0; i < extra; i++) {
    const cx = Math.floor(rng() * cols), cy = Math.floor(rng() * rows);
    const d = DIRS[Math.floor(rng() * 4)];
    const nx = cx + d.dx, ny = cy + d.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    walls[cy * cols + cx] &= ~d.bit;
    walls[ny * cols + nx] &= ~d.opp;
  }
  return { cols, rows, walls, rng };
}

export function neighbours(maze, x, y) {
  const out = [];
  const w = maze.walls[y * maze.cols + x];
  for (const d of DIRS) {
    if (w & d.bit) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows) out.push({ x: nx, y: ny });
  }
  return out;
}

// BFS shortest path (also drives click-to-move and the hint trail).
export function solve(maze, sx, sy, tx, ty) {
  const { cols, rows } = maze;
  const prev = new Int32Array(cols * rows).fill(-2);
  const queue = [sy * cols + sx];
  prev[sy * cols + sx] = -1;
  while (queue.length) {
    const cur = queue.shift();
    if (cur === ty * cols + tx) break;
    const cx = cur % cols, cy = (cur / cols) | 0;
    for (const n of neighbours(maze, cx, cy)) {
      const id = n.y * cols + n.x;
      if (prev[id] === -2) { prev[id] = cur; queue.push(id); }
    }
  }
  const target = ty * cols + tx;
  if (prev[target] === -2) return [];
  const path = [];
  for (let c = target; c !== -1; c = prev[c]) path.push({ x: c % cols, y: (c / cols) | 0 });
  return path.reverse();
}

// Farthest reachable cell from (sx,sy): where the exit gate belongs.
export function farthestCell(maze, sx, sy) {
  const { cols, rows } = maze;
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [sy * cols + sx];
  dist[sy * cols + sx] = 0;
  let best = queue[0];
  while (queue.length) {
    const cur = queue.shift();
    if (dist[cur] > dist[best]) best = cur;
    const cx = cur % cols, cy = (cur / cols) | 0;
    for (const n of neighbours(maze, cx, cy)) {
      const id = n.y * cols + n.x;
      if (dist[id] === -1) { dist[id] = dist[cur] + 1; queue.push(id); }
    }
  }
  return { x: best % cols, y: (best / cols) | 0, dist: dist[best] };
}

// Scatter collectibles on dead ends first (rewarding exploration), then anywhere far.
export function scatter(maze, count, seed, avoid) {
  const rng = makeRng(seed ^ 0x9e3779b9);
  const deadEnds = [], rest = [];
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    if (avoid.some((a) => a.x === x && a.y === y)) continue;
    (neighbours(maze, x, y).length === 1 ? deadEnds : rest).push({ x, y });
  }
  shuffle(rng, deadEnds); shuffle(rng, rest);
  return [...deadEnds, ...rest].slice(0, count);
}
