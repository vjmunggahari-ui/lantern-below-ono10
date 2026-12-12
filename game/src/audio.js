// Tiny WebAudio synth: footsteps, chimes, gate hum. No audio files, no network.
let ctx = null;
function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0) {
  try {
    const a = ac(), o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), a.currentTime + dur);
    g.gain.setValueAtTime(gain, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.connect(g).connect(a.destination);
    o.start(); o.stop(a.currentTime + dur);
  } catch { /* audio is decoration */ }
}
export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.07, 'triangle', 0.03); },
  bump() { tone(90, 0.1, 'square', 0.04, -40); },
  ember() { tone(880, 0.18, 'sine', 0.07); setTimeout(() => tone(1318, 0.22, 'sine', 0.06), 70); },
  key() { tone(659, 0.15, 'sine', 0.08); setTimeout(() => tone(988, 0.25, 'sine', 0.08), 90); },
  gate() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.08), i * 110)); },
  win() { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.09), i * 120)); },
};
