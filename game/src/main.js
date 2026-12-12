// LANTERN BELOW — an original maze game.
// You are the last lantern-keeper under the hill. The dark hides the maze; your lantern
// reveals it, and the map on the right FILLS IN as you walk. Find the brass key, open the
// Sun Gate, gather embers on the way. Every run is timed and every step is counted.
// Controls: WASD / arrows to walk, click any revealed floor to pathfind there,
// H for a hint trail, R for a new maze, 1/2/3 for depth (size), M mute.
import { generateMaze, solve, farthestCell, scatter, neighbours } from './maze.js';
import { sfx } from './audio.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const baseSeed = Number(params.get('seed') || 20261212);

const DEPTHS = [
  { name: 'Shallows', cols: 17, rows: 13, embers: 6 },
  { name: 'Deepwood', cols: 23, rows: 17, embers: 9 },
  { name: 'The Hollow', cols: 29, rows: 21, embers: 12 },
];

const state = {
  screen: 'title', // title | play | win
  depth: 1, level: 1, seed: baseSeed,
  maze: null, player: { x: 0, y: 0, px: 0, py: 0 }, facing: 1,
  exit: null, key: null, hasKey: false, embers: [], embersGot: 0,
  explored: null, trail: [], steps: 0, startAt: 0, elapsed: 0, finishedMs: 0,
  queue: [], hintPath: [], hintUntil: 0, muted: false, shake: 0, particles: [],
  best: JSON.parse(localStorage.getItem('lantern-below-best') || '{}'),
};

function newRun(depth, level, seed) {
  const d = DEPTHS[depth];
  state.depth = depth; state.level = level; state.seed = seed;
  state.maze = generateMaze(d.cols, d.rows, seed + level * 7919);
  state.player = { x: 0, y: 0, px: 0, py: 0 };
  state.exit = farthestCell(state.maze, 0, 0);
  const spots = scatter(state.maze, d.embers + 1, seed + level, [{ x: 0, y: 0 }, state.exit]);
  state.key = spots[0]; state.hasKey = false;
  state.embers = spots.slice(1).map((s) => ({ ...s, got: false }));
  // Two embers sit on the true route so a good run visibly collects; the rest reward detours.
  const route = solve(state.maze, 0, 0, state.key.x, state.key.y)
    .concat(solve(state.maze, state.key.x, state.key.y, state.exit.x, state.exit.y));
  [0.3, 0.65].forEach((f, i) => {
    const c = route[Math.floor(route.length * f)];
    if (c && state.embers[i]) state.embers[i] = { x: c.x, y: c.y, got: false };
  });
  state.embersGot = 0;
  state.explored = new Uint8Array(d.cols * d.rows);
  state.trail = [{ x: 0, y: 0 }];
  state.steps = 0; state.elapsed = 0; state.startAt = performance.now();
  state.queue = []; state.hintPath = []; state.particles = [];
  reveal(0, 0);
  state.screen = 'play';
}

function reveal(x, y) {
  const { cols, rows } = state.maze;
  const R = 3;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    if (dx * dx + dy * dy <= R * R + 2) state.explored[ny * cols + nx] = 1;
  }
}

function exploredPct() {
  let n = 0;
  for (const v of state.explored) n += v;
  return Math.round((n / state.explored.length) * 100);
}

function tryMove(dx, dy) {
  if (state.screen !== 'play') return;
  const p = state.player;
  const ok = neighbours(state.maze, p.x, p.y).some((n) => n.x === p.x + dx && n.y === p.y + dy);
  if (!ok) { state.shake = 5; if (!state.muted) sfx.bump(); return; }
  p.x += dx; p.y += dy;
  if (dx) state.facing = dx;
  state.steps++;
  state.trail.push({ x: p.x, y: p.y });
  reveal(p.x, p.y);
  if (!state.muted) sfx.step();
  burst(p.x, p.y, '#ffd98a', 3);
  checkPickups();
}

function checkPickups() {
  const p = state.player;
  for (const e of state.embers) {
    if (!e.got && e.x === p.x && e.y === p.y) {
      e.got = true; state.embersGot++;
      if (!state.muted) sfx.ember();
      burst(p.x, p.y, '#ffb347', 16);
    }
  }
  if (!state.hasKey && state.key.x === p.x && state.key.y === p.y) {
    state.hasKey = true;
    if (!state.muted) sfx.key();
    burst(p.x, p.y, '#ffe9a8', 22);
  }
  if (p.x === state.exit.x && p.y === state.exit.y) {
    if (state.hasKey) winRun();
    else { state.shake = 6; if (!state.muted) sfx.bump(); }
  }
}

function winRun() {
  state.finishedMs = performance.now() - state.startAt;
  state.screen = 'win';
  if (!state.muted) sfx.win();
  burst(state.exit.x, state.exit.y, '#fff3c4', 60);
  const k = `${state.depth}-${state.level}`;
  const score = scoreRun();
  if (!state.best[k] || score > state.best[k]) {
    state.best[k] = score;
    localStorage.setItem('lantern-below-best', JSON.stringify(state.best));
  }
}

function scoreRun() {
  const secs = (state.finishedMs || performance.now() - state.startAt) / 1000;
  const par = state.exit.dist;
  return Math.max(0, Math.round(
    1000 + state.embersGot * 150 + exploredPct() * 4
    - Math.max(0, state.steps - par) * 3 - Math.floor(secs) * 2,
  ));
}

function burst(cx, cy, color, n) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      cx, cy, dx: (Math.random() - 0.5) * 0.9, dy: (Math.random() - 0.7) * 0.9,
      life: 1, color, r: 1.5 + Math.random() * 2.5,
    });
  }
}

// ---------- layout ----------
const BOARD = { x: 34, y: 96, w: 838, h: 590 };
const PANEL = { x: 896, y: 96, w: 350, h: 590 };
function cellSize() {
  return Math.min(BOARD.w / state.maze.cols, BOARD.h / state.maze.rows);
}
function boardOrigin() {
  const cs = cellSize();
  return {
    cs,
    ox: BOARD.x + (BOARD.w - cs * state.maze.cols) / 2,
    oy: BOARD.y + (BOARD.h - cs * state.maze.rows) / 2,
  };
}

// ---------- drawing ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a2436'); g.addColorStop(0.55, '#071a28'); g.addColorStop(1, '#04101a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // drifting spores
  ctx.fillStyle = 'rgba(255,217,138,0.5)';
  for (let i = 0; i < 42; i++) {
    const x = ((i * 173 + t * 0.008 * (1 + (i % 5))) % W);
    const y = (i * 97 + Math.sin(t * 0.001 + i) * 14 + H) % H;
    ctx.globalAlpha = 0.12 + (i % 4) * 0.06;
    ctx.beginPath(); ctx.arc(x, y, 1.4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHeader() {
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText('🏮 LANTERN BELOW', 34, 42);
  ctx.fillStyle = '#9fc6d8';
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText('the maze is dark — your map fills in as you walk', 36, 72);

  const secs = state.screen === 'win' ? state.finishedMs / 1000
    : state.screen === 'play' ? (performance.now() - state.startAt) / 1000 : 0;
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(Math.floor(secs % 60)).padStart(2, '0');
  const chips = [
    ['⏱ TIME', `${mm}:${ss}`],
    ['👣 STEPS', String(state.steps)],
    ['🔥 EMBERS', `${state.embersGot}/${state.embers.length}`],
    ['🗺 MAP', `${exploredPct()}%`],
    ['🗝 KEY', state.hasKey ? 'YES' : '—'],
  ];
  let x = 560;
  for (const [label, value] of chips) {
    ctx.fillStyle = 'rgba(13,43,58,0.92)';
    roundRect(x, 18, 128, 54, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,0.35)'; ctx.stroke();
    ctx.fillStyle = '#9fc6d8'; ctx.font = '700 11px Georgia, serif';
    ctx.fillText(label, x + 12, 34);
    ctx.fillStyle = '#fff3d6'; ctx.font = '700 22px Georgia, serif';
    ctx.fillText(value, x + 12, 56);
    x += 140;
  }
}

function drawMaze(t) {
  const { cols, rows, walls } = state.maze;
  const { cs, ox, oy } = boardOrigin();
  const shakeX = state.shake ? (Math.random() - 0.5) * state.shake : 0;
  ctx.save(); ctx.translate(shakeX, 0);
  // board slab
  ctx.fillStyle = '#0b2233';
  roundRect(BOARD.x - 10, BOARD.y - 10, BOARD.w + 20, BOARD.h + 20, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.28)'; ctx.lineWidth = 2; ctx.stroke();

  // floor: revealed cells glow warm, unrevealed stay deep blue (but the maze shape reads)
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const seen = state.explored[y * cols + x];
    const px = ox + x * cs, py = oy + y * cs;
    ctx.fillStyle = seen
      ? ((x + y) % 2 ? '#274b5e' : '#2c5468')
      : ((x + y) % 2 ? '#10293c' : '#122e42');
    ctx.fillRect(px, py, cs + 0.5, cs + 0.5);
  }
  // walked trail
  ctx.strokeStyle = 'rgba(255,205,110,0.8)';
  ctx.lineWidth = Math.max(3, cs * 0.22); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  state.trail.forEach((c, i) => {
    const px = ox + (c.x + 0.5) * cs, py = oy + (c.y + 0.5) * cs;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  // hint trail
  if (state.hintPath.length && performance.now() < state.hintUntil) {
    ctx.strokeStyle = 'rgba(140,240,255,0.85)';
    ctx.setLineDash([2, 7]); ctx.lineWidth = 3;
    ctx.beginPath();
    state.hintPath.forEach((c, i) => {
      const px = ox + (c.x + 0.5) * cs, py = oy + (c.y + 0.5) * cs;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  // embers + key + gate
  for (const e of state.embers) {
    if (e.got) continue;
    const px = ox + (e.x + 0.5) * cs, py = oy + (e.y + 0.5) * cs;
    const pulse = 1 + Math.sin(t * 0.006 + e.x * 2 + e.y) * 0.18;
    const g = ctx.createRadialGradient(px, py, 0, px, py, cs * 0.62 * pulse);
    g.addColorStop(0, 'rgba(255,190,80,0.95)'); g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px, py, cs * 0.62 * pulse, 0, 7); ctx.fill();
    ctx.font = `${cs * 0.62}px serif`; ctx.textAlign = 'center';
    ctx.fillText('🔥', px, py + cs * 0.22);
  }
  if (!state.hasKey) {
    const px = ox + (state.key.x + 0.5) * cs, py = oy + (state.key.y + 0.5) * cs;
    const g = ctx.createRadialGradient(px, py, 0, px, py, cs * 0.95);
    g.addColorStop(0, 'rgba(255,233,168,0.9)'); g.addColorStop(1, 'rgba(255,217,138,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, cs * 0.95, 0, 7); ctx.fill();
    ctx.font = `${cs * 0.78}px serif`; ctx.textAlign = 'center';
    ctx.fillText('🗝️', px, py + cs * 0.27);
  }
  { // Sun Gate (exit)
    const px = ox + (state.exit.x + 0.5) * cs, py = oy + (state.exit.y + 0.5) * cs;
    const pulse = 1 + Math.sin(t * 0.005) * 0.12;
    const g = ctx.createRadialGradient(px, py, 0, px, py, cs * 1.5 * pulse);
    g.addColorStop(0, state.hasKey ? 'rgba(255,244,190,1)' : 'rgba(160,220,255,0.75)');
    g.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, cs * 1.5 * pulse, 0, 7); ctx.fill();
    ctx.font = `${cs * 0.92}px serif`; ctx.textAlign = 'center';
    ctx.fillText('🚪', px, py + cs * 0.32);
    ctx.fillStyle = '#fff3d6'; ctx.font = `700 ${Math.max(11, cs * 0.34)}px Georgia, serif`;
    ctx.fillText(state.hasKey ? 'SUN GATE — OPEN' : 'SUN GATE', px, py - cs * 0.62);
  }
  // walls: thick stone with a lit top edge
  ctx.lineCap = 'round';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const w = walls[y * cols + x];
    const px = ox + x * cs, py = oy + y * cs;
    const seen = state.explored[y * cols + x];
    ctx.strokeStyle = seen ? '#d9b878' : '#3d6a82';
    ctx.lineWidth = Math.max(3, cs * 0.17);
    ctx.beginPath();
    if (w & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cs, py); }
    if (w & 2) { ctx.moveTo(px + cs, py); ctx.lineTo(px + cs, py + cs); }
    if (w & 4) { ctx.moveTo(px, py + cs); ctx.lineTo(px + cs, py + cs); }
    if (w & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + cs); }
    ctx.stroke();
  }
  // lantern light around the player
  const p = state.player;
  const px = ox + (p.px + 0.5) * cs, py = oy + (p.py + 0.5) * cs;
  const lg = ctx.createRadialGradient(px, py, 0, px, py, cs * 4.4);
  lg.addColorStop(0, 'rgba(255,220,150,0.34)');
  lg.addColorStop(0.55, 'rgba(255,200,110,0.13)');
  lg.addColorStop(1, 'rgba(255,200,110,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(px, py, cs * 4.4, 0, 7); ctx.fill();
  // keeper
  ctx.save();
  ctx.translate(px, py + Math.sin(t * 0.008) * cs * 0.04);
  ctx.scale(state.facing, 1);
  ctx.font = `${cs * 0.95}px serif`; ctx.textAlign = 'center';
  ctx.fillText('🧙', 0, cs * 0.34);
  ctx.restore();
  ctx.font = `${cs * 0.55}px serif`; ctx.textAlign = 'center';
  ctx.fillText('🏮', px + state.facing * cs * 0.42, py + cs * 0.3);
  // particles
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(ox + (pt.cx + 0.5 + pt.dx * (1 - pt.life)) * cs,
      oy + (pt.cy + 0.5 + pt.dy * (1 - pt.life)) * cs, pt.r, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawPanel(t) {
  ctx.fillStyle = 'rgba(10,34,50,0.95)';
  roundRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 21px Georgia, serif';
  ctx.fillText('🗺  YOUR MAP', PANEL.x + 22, PANEL.y + 32);
  ctx.fillStyle = '#9fc6d8'; ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText('it fills in everywhere you walk', PANEL.x + 22, PANEL.y + 58);

  // minimap: only explored cells are drawn — the map literally fills as you go
  const { cols, rows, walls } = state.maze;
  const mw = PANEL.w - 44, mh = 300;
  const ms = Math.min(mw / cols, mh / rows);
  const mapH = ms * rows;
  const mx = PANEL.x + (PANEL.w - ms * cols) / 2, my = PANEL.y + 82;
  ctx.fillStyle = '#06141f';
  roundRect(mx - 8, my - 8, ms * cols + 16, ms * rows + 16, 10); ctx.fill();
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (!state.explored[y * cols + x]) continue;
    ctx.fillStyle = '#2c5468';
    ctx.fillRect(mx + x * ms, my + y * ms, ms + 0.5, ms + 0.5);
    ctx.strokeStyle = '#d9b878'; ctx.lineWidth = Math.max(1, ms * 0.16);
    const w = walls[y * cols + x], px = mx + x * ms, py = my + y * ms;
    ctx.beginPath();
    if (w & 1) { ctx.moveTo(px, py); ctx.lineTo(px + ms, py); }
    if (w & 2) { ctx.moveTo(px + ms, py); ctx.lineTo(px + ms, py + ms); }
    if (w & 4) { ctx.moveTo(px, py + ms); ctx.lineTo(px + ms, py + ms); }
    if (w & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + ms); }
    ctx.stroke();
  }
  const dot = (c, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(mx + (c.x + 0.5) * ms, my + (c.y + 0.5) * ms, r, 0, 7); ctx.fill();
  };
  for (const e of state.embers) if (!e.got && state.explored[e.y * cols + e.x]) dot(e, '#ffb347', 3);
  if (!state.hasKey && state.explored[state.key.y * cols + state.key.x]) dot(state.key, '#ffe9a8', 4);
  dot(state.exit, state.hasKey ? '#fff3c4' : '#8ce8ff', 4.5 + Math.sin(t * 0.006) * 1.2);
  dot(state.player, '#ffffff', 4);
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(mx + (state.player.x + 0.5) * ms, my + (state.player.y + 0.5) * ms, 7, 0, 7); ctx.stroke();

  let ly = my + ms * rows + 42;
  const line = (txt, color = '#dceef6', font = '16px Georgia, serif') => {
    ctx.fillStyle = color; ctx.font = font;
    ctx.fillText(txt, PANEL.x + 22, ly); ly += 27;
  };
  line(`Depth ${state.level} · ${DEPTHS[state.depth].name}  (${cols}×${rows})`, '#ffd98a', '700 17px Georgia, serif');
  line(state.hasKey ? '🗝  Key found — the Sun Gate is open!' : '🗝  Find the brass key first');
  line(`🔥  Embers ${state.embersGot}/${state.embers.length}   ·   👣 ${state.steps} steps`);
  line(`🗺  Map explored ${exploredPct()}%`);
  ly += 6;
  line('WASD / arrows — walk', '#9fc6d8', '15px Georgia, serif');
  line('Click revealed floor — walk there', '#9fc6d8', '15px Georgia, serif');
  line('H hint · R new maze · 1/2/3 depth', '#9fc6d8', '15px Georgia, serif');
  ly += 10;
  ctx.fillStyle = 'rgba(255,217,138,0.1)';
  roundRect(PANEL.x + 18, ly - 14, PANEL.w - 36, 86, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.4)'; ctx.stroke();
  ly += 12;
  line('★  Score = speed + few steps', '#ffd98a', '700 15px Georgia, serif');
  line('     + embers + map explored', '#dceef6', '15px Georgia, serif');
  line(`     Shortest path here: ${state.exit.dist} steps`, '#9fc6d8', '15px Georgia, serif');
}

function overlay(title, lines, footer) {
  ctx.fillStyle = 'rgba(4,14,22,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(10,34,50,0.97)';
  roundRect(340, 150, 600, 420, 22); ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 52px Georgia, serif';
  ctx.fillText(title, W / 2, 225);
  ctx.fillStyle = '#dceef6'; ctx.font = '20px Georgia, serif';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 295 + i * 34));
  ctx.fillStyle = '#fff3d6'; ctx.font = '700 23px Georgia, serif';
  ctx.fillText(footer, W / 2, 520);
}

function draw(t) {
  drawBackground(t);
  if (state.maze) { drawHeader(); drawMaze(t); drawPanel(t); }
  if (state.screen === 'title') {
    overlay('🏮 LANTERN BELOW', [
      'The hill swallowed the sun. You kept the last lantern.',
      'Walk the dark maze — your map fills in as you go.',
      'Find the brass key 🗝, gather embers 🔥,',
      'and open the Sun Gate 🚪 before the dark wins.',
      '',
      'WASD / arrows or click to walk · H for a hint',
    ], '▶  Click or press Enter to descend');
  } else if (state.screen === 'win') {
    const secs = state.finishedMs / 1000;
    overlay('☀️ THE SUN RETURNS', [
      `Time ${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}   ·   Steps ${state.steps}   ·   Map ${exploredPct()}%`,
      `Embers ${state.embersGot}/${state.embers.length}   ·   Shortest path ${state.exit.dist} steps`,
      '',
      `SCORE  ${scoreRun()}`,
      state.best[`${state.depth}-${state.level}`] ? `Best on this depth: ${state.best[`${state.depth}-${state.level}`]}` : '',
    ], '▶  Enter — descend deeper (next level)');
  }
}

// ---------- loop ----------
let lastMove = 0;
function frame(t) {
  const p = state.player;
  p.px += (p.x - p.px) * 0.22;
  p.py += (p.y - p.py) * 0.22;
  if (state.queue.length && t - lastMove > 95) {
    const next = state.queue.shift();
    tryMove(next.x - p.x, next.y - p.y);
    lastMove = t;
  }
  for (const pt of state.particles) pt.life -= 0.02;
  state.particles = state.particles.filter((pt) => pt.life > 0);
  if (state.shake) state.shake = Math.max(0, state.shake - 0.7);
  draw(t);
  requestAnimationFrame(frame);
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (state.screen === 'title' && (k === 'enter' || k === ' ')) { newRun(1, 1, baseSeed); return; }
  if (state.screen === 'win' && k === 'enter') { newRun(state.depth, state.level + 1, baseSeed + state.level * 104729); return; }
  const moves = { w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] };
  if (moves[k]) { state.queue = []; tryMove(...moves[k]); e.preventDefault(); }
  else if (k === 'h') {
    const target = state.hasKey ? state.exit : state.key;
    state.hintPath = solve(state.maze, state.player.x, state.player.y, target.x, target.y);
    state.hintUntil = performance.now() + 3500;
  } else if (k === 'r') newRun(state.depth, state.level, (Math.random() * 1e9) | 0);
  else if (k === 'm') state.muted = !state.muted;
  else if (['1', '2', '3'].includes(k)) newRun(Number(k) - 1, 1, baseSeed);
});
cv.addEventListener('click', (e) => {
  if (state.screen === 'title') { newRun(1, 1, baseSeed); return; }
  if (state.screen === 'win') { newRun(state.depth, state.level + 1, baseSeed + state.level * 104729); return; }
  const r = cv.getBoundingClientRect();
  const mx = (e.clientX - r.left) * (W / r.width);
  const my = (e.clientY - r.top) * (H / r.height);
  const { cs, ox, oy } = boardOrigin();
  const cx = Math.floor((mx - ox) / cs), cy = Math.floor((my - oy) / cs);
  if (cx < 0 || cy < 0 || cx >= state.maze.cols || cy >= state.maze.rows) return;
  if (!state.explored[cy * state.maze.cols + cx]) return; // only walk where the map is lit
  state.queue = solve(state.maze, state.player.x, state.player.y, cx, cy).slice(1);
});

// ---------- screenshot staging (deterministic, real gameplay states) ----------
function stageShot() {
  if (!shotMode) { newRun(1, 1, baseSeed); state.screen = 'title'; return; }
  newRun(1, 1, baseSeed);
  const walk = (path) => { for (const c of path) tryMove(c.x - state.player.x, c.y - state.player.y); };
  const toKey = solve(state.maze, 0, 0, state.key.x, state.key.y);
  if (shotMode === 'cover') {
    walk(toKey.slice(1, Math.floor(toKey.length * 0.72)));
    state.startAt = performance.now() - 47000;
  } else if (shotMode === 'play') {
    walk(toKey.slice(1));
    const toExit = solve(state.maze, state.player.x, state.player.y, state.exit.x, state.exit.y);
    walk(toExit.slice(1, Math.floor(toExit.length * 0.45)));
    state.hintPath = solve(state.maze, state.player.x, state.player.y, state.exit.x, state.exit.y);
    state.hintUntil = performance.now() + 60000;
    state.startAt = performance.now() - 83000;
  } else if (shotMode === 'map') {
    walk(toKey.slice(1));
    const toExit = solve(state.maze, state.player.x, state.player.y, state.exit.x, state.exit.y);
    walk(toExit.slice(1, Math.floor(toExit.length * 0.8)));
    state.startAt = performance.now() - 124000;
  } else if (shotMode === 'win') {
    walk(toKey.slice(1));
    walk(solve(state.maze, state.player.x, state.player.y, state.exit.x, state.exit.y).slice(1));
    state.finishedMs = 96000;
  }
  state.player.px = state.player.x; state.player.py = state.player.y;
  state.particles = [];
}
stageShot();
requestAnimationFrame(frame);
