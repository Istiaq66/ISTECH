// Arcade sound: every effect and the music loop are synthesised with WebAudio (no files).
// Off by default. Nothing plays until the visitor turns sound on; the choice is remembered.

const PREF = 'pg-arcade-sound';
let ac = null;
let master = null;
let on = (() => { try { return localStorage.getItem(PREF) === '1'; } catch { return false; } })();
let noiseBuf = null;

function ensure() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.32;
    master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

function tone({ f, to, t = 0, d = 0.08, type = 'square', v = 0.5, dest = master }) {
  const now = ac.currentTime + t;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, now);
  if (to) o.frequency.exponentialRampToValueAtTime(to, now + d);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(v, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, now + d);
  o.connect(g).connect(dest);
  o.start(now);
  o.stop(now + d + 0.02);
}

function noise({ t = 0, d = 0.15, v = 0.4, cutoff = 2000 }) {
  const now = ac.currentTime + t;
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const g = ac.createGain();
  g.gain.setValueAtTime(v, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + d);
  src.connect(filter).connect(g).connect(master);
  src.start(now);
  src.stop(now + d + 0.02);
}

const arp = (notes, step = 0.06, type = 'square', v = 0.35) => notes.forEach((f, i) => tone({ f, t: i * step, d: step * 1.6, type, v }));

const SFX = {
  click: () => tone({ f: 1200, d: 0.03, v: 0.2 }),
  launch: () => tone({ f: 440, to: 880, d: 0.1, v: 0.3 }),
  paddle: () => tone({ f: 330, d: 0.05, v: 0.3 }),
  hit: () => tone({ f: 520, d: 0.04, v: 0.25 }),
  steel: () => tone({ f: 180, d: 0.06, type: 'triangle', v: 0.4 }),
  break: () => { noise({ d: 0.08, v: 0.25, cutoff: 3000 }); tone({ f: 660, to: 220, d: 0.12, type: 'triangle', v: 0.35 }); },
  power: () => arp([523, 659, 784, 1046]),
  lose: () => tone({ f: 330, to: 90, d: 0.45, type: 'sawtooth', v: 0.25 }),
  level: () => arp([523, 659, 784, 1046, 1318], 0.07),
  win: () => arp([392, 523, 659, 784, 1046, 1318], 0.08, 'triangle', 0.45),
  coin: () => { tone({ f: 988, d: 0.06, v: 0.25 }); tone({ f: 1318, t: 0.06, d: 0.14, v: 0.25 }); },
  ticket: () => arp([784, 988, 1175], 0.05, 'triangle', 0.3),
  jump: () => tone({ f: 300, to: 620, d: 0.14, v: 0.25 }),
  lane: () => tone({ f: 600, d: 0.03, type: 'triangle', v: 0.25 }),
  crash: () => { noise({ d: 0.35, v: 0.5, cutoff: 1200 }); tone({ f: 160, to: 60, d: 0.35, type: 'sawtooth', v: 0.3 }); },
  near: () => tone({ f: 880, to: 1320, d: 0.08, type: 'triangle', v: 0.2 }),
  strike: () => { noise({ d: 0.05, v: 0.35, cutoff: 4000 }); tone({ f: 240, d: 0.05, type: 'triangle', v: 0.4 }); },
  clack: () => tone({ f: 900, d: 0.03, type: 'triangle', v: 0.3 }),
  pocket: () => { tone({ f: 220, d: 0.1, type: 'triangle', v: 0.45 }); tone({ f: 330, t: 0.08, d: 0.12, type: 'triangle', v: 0.35 }); },
  cut: () => { noise({ d: 0.12, v: 0.3, cutoff: 5000 }); tone({ f: 880, to: 1760, d: 0.18, type: 'triangle', v: 0.3 }); },
  snap: () => { noise({ d: 0.2, v: 0.45, cutoff: 1500 }); tone({ f: 400, to: 100, d: 0.3, type: 'sawtooth', v: 0.25 }); },
  claw: () => tone({ f: 200, to: 420, d: 0.6, type: 'sawtooth', v: 0.15 }),
  meow: () => { tone({ f: 620, to: 940, d: 0.12, type: 'triangle', v: 0.22 }); tone({ f: 940, to: 520, t: 0.12, d: 0.26, type: 'triangle', v: 0.22 }); },
  dance: () => arp([392, 523, 659, 523, 440, 587, 698, 587, 392, 523, 659, 784], 0.15, 'triangle', 0.22),
  hop: () => noise({ d: 0.05, v: 0.2, cutoff: 500 }),
  purr: () => { for (let i = 0; i < 6; i++) noise({ t: i * 0.11, d: 0.09, v: 0.18, cutoff: 260 }); },
  sign: () => { tone({ f: 120, d: 0.12, type: 'sawtooth', v: 0.12 }); tone({ f: 1500, t: 0.02, d: 0.05, v: 0.08 }); },
  switch: () => { noise({ d: 0.03, v: 0.3, cutoff: 6000 }); },
  flip: () => tone({ f: 700, to: 500, d: 0.06, type: 'triangle', v: 0.2 }),
  match: () => arp([659, 988], 0.07, 'triangle', 0.35),
  miss: () => tone({ f: 220, d: 0.12, type: 'triangle', v: 0.25 }),
  squash: () => { noise({ d: 0.06, v: 0.3, cutoff: 2500 }); tone({ f: 300, to: 150, d: 0.08, v: 0.2 }); },
  merge: () => tone({ f: 500, to: 750, d: 0.08, type: 'triangle', v: 0.25 }),
  clear: () => arp([659, 784, 988, 1318], 0.05, 'triangle', 0.35),
};

export const soundOn = () => on;

export function setSound(value) {
  on = Boolean(value);
  try { localStorage.setItem(PREF, on ? '1' : '0'); } catch { /* ignore */ }
  if (on) ensure(); else stopMusic();
}

export function sfx(name) {
  if (!on || !SFX[name]) return;
  if (!ensure()) return;
  SFX[name]();
}

// ---------- music: a short original chiptune loop ----------
const BPM = 112;
const E = 60 / BPM / 2; // one eighth note
const N = (m) => 440 * 2 ** ((m - 69) / 12);
// lead (midi, 0 = rest) and bass, eight bars of eighths
const LEAD = [69, 72, 76, 74, 72, 0, 67, 69, 72, 76, 79, 76, 74, 72, 74, 0,
  69, 72, 76, 74, 72, 0, 76, 77, 76, 74, 72, 71, 69, 0, 0, 0,
  65, 69, 72, 69, 67, 0, 64, 65, 67, 71, 74, 71, 72, 0, 74, 76,
  77, 76, 74, 72, 74, 72, 71, 67, 69, 0, 72, 0, 69, 0, 0, 0];
const BASS = [45, 45, 52, 45, 41, 41, 48, 41, 48, 48, 55, 48, 43, 43, 50, 43];
let musicTimer = 0;
let musicGain = null;
let step = 0;
let nextAt = 0;
let musicWanted = false;

export const musicOn = () => musicWanted;

export function setMusic(value) {
  musicWanted = Boolean(value);
  if (musicWanted && on) startMusic(); else stopMusic();
}

function startMusic() {
  if (musicTimer || !ensure()) return;
  musicGain = ac.createGain();
  musicGain.gain.value = 0.35;
  musicGain.connect(master);
  step = 0;
  nextAt = ac.currentTime + 0.05;
  musicTimer = setInterval(() => {
    while (nextAt < ac.currentTime + 0.2) {
      const m = LEAD[step % LEAD.length];
      if (m) tone({ f: N(m), t: nextAt - ac.currentTime, d: E * 0.9, type: 'triangle', v: 0.35, dest: musicGain });
      if (step % 4 === 0) tone({ f: N(BASS[(step / 4) % BASS.length]), t: nextAt - ac.currentTime, d: E * 3.6, type: 'square', v: 0.16, dest: musicGain });
      step += 1;
      nextAt += E;
    }
  }, 60);
}

function stopMusic() {
  clearInterval(musicTimer);
  musicTimer = 0;
  if (musicGain) { musicGain.disconnect(); musicGain = null; }
}

// the loop rests while the tab is hidden
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopMusic(); else if (musicWanted && on) startMusic();
});
