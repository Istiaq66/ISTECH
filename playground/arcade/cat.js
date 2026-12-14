// The arcade cat, on screen: plays the plans from core/cat.js on the .kitty layer and answers
// taps. Its tap target (the .obj button) follows it. With reduced motion it never walks;
// taps only change its pose.
import { HOME, roamPlan, backFrom, tapAction, nextNap } from './core/cat.js';

const TOASTS = {
  purr: 'arcade.purr', meow: 'arcade.cat_meow', stretch: 'arcade.cat_stretch', walk: 'arcade.cat_walk',
  groom: 'arcade.cat_groom', blink: 'arcade.cat_blink', home: 'arcade.cat_home', dance: 'arcade.cat_dance',
};
const SOUNDS = { purr: 'purr', meow: 'meow', blink: 'purr', dance: 'dance' };
const DANCE_MS = 3600;

export function initCat({ pan, btn, s, toast, sfx, reduced }) {
  const kitty = pan.querySelector('.kitty');
  const face = kitty.querySelector('.face');
  const rand = Math.random;
  let pos = { ...HOME };
  let at = 'home'; // home | busy (moving) | out (sitting on the cabinets)
  let last = null;
  let run = 0; // bumping it cancels whatever the cat was doing
  let napT = 0;
  let anim = null;

  const pose = (p) => { kitty.dataset.pose = p; };
  const label = () => {
    const key = at === 'home' ? 'arcade.obj_cat' : 'arcade.obj_cat_out';
    btn.dataset.i18nLabel = key;
    btn.setAttribute('aria-label', s(key));
  };
  // the button is 118×118 scene units, standing on the cat's feet
  const follow = (x, y) => { btn.style.setProperty('--x', Math.round(x - 59)); btn.style.setProperty('--y', Math.round(y - 92)); };
  const place = (p) => { pos = { x: p.x, y: p.y }; kitty.style.transform = `translate(${p.x}px, ${p.y}px)`; follow(p.x, p.y); };
  const wait = (ms, id) => new Promise((r) => { setTimeout(() => r(id === run), ms); });
  const busy = () => document.hidden || document.querySelector('dialog[open]');

  function track() {
    if (!anim) return;
    const m = new DOMMatrix(getComputedStyle(kitty).transform);
    follow(m.e, m.f);
    requestAnimationFrame(track);
  }

  async function move(step, id) {
    face.setAttribute('transform', step.x > pos.x ? 'scale(-1 1)' : '');
    pose('stand');
    kitty.classList.add(step.kind === 'walk' ? 'walking' : 'leaping');
    const frames = [];
    const n = step.kind === 'jump' ? 10 : 1;
    const lift = Math.max(30, Math.abs(step.y - pos.y) * 0.35);
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      const x = pos.x + (step.x - pos.x) * t;
      const y = pos.y + (step.y - pos.y) * t - (step.kind === 'jump' ? lift * 4 * t * (1 - t) : 0);
      frames.push({ transform: `translate(${x}px, ${y}px)` });
    }
    if (step.kind === 'jump') sfx('hop');
    anim = kitty.animate(frames, { duration: step.ms, easing: 'linear' });
    track();
    await anim.finished.catch(() => {});
    anim = null;
    kitty.classList.remove('walking', 'leaping');
    if (id === run) place(step);
  }

  async function play(steps, id) {
    for (const step of steps) {
      if (id !== run) return false;
      if (step.kind === 'walk' || step.kind === 'jump') await move(step, id);
      else { pose(step.pose); if (step.ms && !(await wait(step.ms, id))) return false; }
    }
    return id === run;
  }

  function settle() {
    at = 'home';
    face.setAttribute('transform', '');
    pose('curl');
    label();
    nap();
  }

  function nap() {
    clearTimeout(napT);
    if (reduced()) return;
    napT = setTimeout(() => { if (at === 'home' && !busy()) roam(); else nap(); }, nextNap(rand));
  }

  async function roam() {
    clearTimeout(napT);
    const id = ++run;
    at = 'busy';
    label();
    const plan = roamPlan(rand);
    if (!(await play(plan.go, id))) return;
    at = 'out';
    if (await play(plan.stay, id)) goHome();
  }

  async function goHome() {
    const id = ++run;
    at = 'busy';
    if (await play(backFrom(pos.x), id)) settle();
  }

  // a tap at home: a short show, then back to sleep
  async function atHome(a) {
    const id = ++run;
    pan.classList.remove('cat-awake');
    if (a === 'walk') { roam(); return; }
    if (a === 'purr') {
      pose('curl');
      pan.classList.add('cat-awake');
      if (await wait(2600, id)) pan.classList.remove('cat-awake');
      return;
    }
    if (a === 'meow') { pose('meow'); if (await wait(1800, id)) pose('curl'); return; }
    if (a === 'dance') { pose('dance'); if (await wait(DANCE_MS, id)) pose('curl'); return; }
    if (a === 'stretch' && (await play([{ kind: 'pose', pose: 'stand', ms: 300 }, { kind: 'pose', pose: 'stretch', ms: 1300 }, { kind: 'pose', pose: 'stand', ms: 300 }], id))) pose('curl');
  }

  // a tap while it sits on the cabinets: it answers, sits a bit more, and goes home
  async function outThere(a) {
    if (a === 'home') { goHome(); return; }
    const id = ++run;
    pose(a);
    if (!(await wait({ blink: 2400, dance: DANCE_MS }[a] ?? 2200, id))) return;
    pose('sit');
    if (await wait(2500, id)) goHome();
  }

  function tap() {
    if (at === 'busy') { sfx('meow'); toast(s('arcade.cat_meow')); return; } // it is on its way
    const a = tapAction({ at, last, reduced: reduced() }, rand);
    last = a;
    if (SOUNDS[a]) sfx(SOUNDS[a]);
    toast(s(TOASTS[a]));
    if (at === 'home') atHome(a);
    else outThere(a);
  }

  place(HOME);
  label();
  nap();
  return { tap };
}
