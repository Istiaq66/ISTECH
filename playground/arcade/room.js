// The room around the cabinets: the panorama, tickets, the prize counter, the claw machine,
// the jukebox, the token machine, the cat, the neon sign, the light switch, the posters and
// the LED scoreboard. The save itself lives in arcade.js; this module reads it and asks
// arcade.js to commit changes.
import { PRIZES, PLUSHIES, BONUS, GAMES, buy, playClaw, claimBonus, applyWallet, dailyFor, dateKey } from './core/economy.js';
import { sfx, soundOn, setSound, musicOn, setMusic } from './sound.js';
import { initHall } from './hall.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const SIGNS = 5;

export function initRoom({ getSave, commit, s, fmt, tpl, fmtTime, bestText, reduced, hall, sitekey }) {
  const pan = $('.pan');
  const view = $('.pan-view');
  const toastEl = $('.scene .toast');
  const prizeDlg = $('dialog.prizes');
  const boardDlg = $('dialog.board');
  const hallUi = initHall({ dialog: boardDlg, hall, s, fmt, tpl, fmtTime, getSave, commit, sitekey });
  let shown = null; // tickets on screen, for the little bump
  // a joined player spends on the server; while it can't be reached the shops wait
  const waiting = () => hall.joined() && !hall.online();
  // locked while offline: ask the server again before saying "back soon"
  const stillWaiting = async () => { if (waiting()) await hall.sync(); return waiting(); };

  // ---------- toast ----------
  let toastT = 0;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('on'), 2800);
  }

  // ---------- panning ----------
  const left = $('.pan-left');
  const right = $('.pan-right');
  function arrows() {
    const max = view.scrollWidth - view.clientWidth;
    left.hidden = right.hidden = max < 4;
    left.disabled = view.scrollLeft < 4;
    right.disabled = view.scrollLeft > max - 4;
  }
  const nudge = (d) => view.scrollBy({ left: d * view.clientWidth * 0.7, behavior: reduced() ? 'auto' : 'smooth' });
  left.addEventListener('click', () => nudge(-1));
  right.addEventListener('click', () => nudge(1));
  view.addEventListener('scroll', arrows, { passive: true });
  new ResizeObserver(arrows).observe(view);
  // start with the cabinets in view
  view.scrollLeft = (711 / 1400) * view.scrollWidth - view.clientWidth / 2;
  arrows();

  // ---------- render from the save ----------
  const today = () => dateKey(new Date());
  function render() {
    const save = getSave();
    const owned = new Set(save.prizes);
    // SVG elements have no .hidden property: set the attribute itself
    for (const el of $$('[data-prize]', pan)) el.toggleAttribute('hidden', !owned.has(el.dataset.prize));
    for (const el of $$('[data-plush-in]', pan)) el.toggleAttribute('hidden', owned.has(el.dataset.plushIn));

    const n = save.tickets;
    $('.tix-n').textContent = fmt(n);
    if (shown !== null && n > shown && !reduced()) {
      const t = $('.tix');
      t.classList.remove('bump'); void t.offsetWidth; t.classList.add('bump');
    }
    shown = n;
    for (const el of $$('.sheet-tix')) el.textContent = `${s('arcade.tickets')}: ${fmt(n)}`;

    const ch = dailyFor(today());
    const done = save.daily.date === today() && save.daily.done;
    $('.led-tix', pan).textContent = `${s('arcade.tickets')} ${fmt(n)}`;
    $('.led-g', pan).textContent = s(`arcade.${ch.game}`);
    $('.led-c', pan).textContent = `${tpl(s(`arcade.ch_${ch.game}`), { n: fmt(ch.target) })}${done ? ' ✓' : ''}`;
    $('.led-r', pan).textContent = hallUi.ledText();
    pan.classList.toggle('bonus-ready', save.bonus !== today());

    const music = musicOn() && soundOn();
    pan.classList.toggle('music', music);
    $('[data-obj="jukebox"]').setAttribute('aria-pressed', String(music));
    $('.snd').setAttribute('aria-pressed', String(soundOn()));
    if (prizeDlg.open) renderPrizes();
    if (boardDlg.open) renderBoard();
  }

  // ---------- prize counter ----------
  const icon = (id) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 40 40');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('p-ico');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#p-${id}`);
    svg.append(use);
    return svg;
  };
  const span = (cls, text) => { const e = document.createElement('span'); e.className = cls; e.textContent = text; return e; };

  function renderPrizes() {
    const save = getSave();
    const list = $('.prize-list', prizeDlg);
    const focused = document.activeElement?.dataset?.buy;
    list.replaceChildren(...PRIZES.map((p) => {
      const li = document.createElement('li');
      const own = save.prizes.includes(p.id);
      li.className = own ? 'owned' : '';
      li.append(icon(p.id), span('p-name', s(`arcade.prize_${p.id}`)));
      if (own) li.append(span('p-own', s('arcade.owned')));
      else {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'p-buy';
        b.dataset.buy = p.id;
        b.textContent = `${s('arcade.trade')} · ${tpl(s('arcade.price'), { n: fmt(p.price) })}`;
        b.disabled = save.tickets < p.price || waiting();
        li.append(b);
      }
      return li;
    }));
    const plush = save.prizes.filter((p) => PLUSHIES.includes(p));
    const pl = $('.plush-list', prizeDlg);
    pl.replaceChildren(...(plush.length
      ? plush.map((p) => { const li = document.createElement('li'); li.append(icon(p), span('p-name', s(`arcade.prize_${p}`))); return li; })
      : [Object.assign(document.createElement('li'), { className: 'none', textContent: s('arcade.plush_none') })]));
    if (focused) ($(`[data-buy="${focused}"]`, list) ?? $('.g-close', prizeDlg)).focus();
  }

  const bought = (id) => {
    sfx('ticket');
    $('.sheet-status', prizeDlg).textContent = `${s(`arcade.prize_${id}`)}: ${s('arcade.owned')}`;
    $('.g-close', prizeDlg).focus();
  };
  $('.prize-list', prizeDlg).addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-buy]');
    const id = btn?.dataset.buy;
    if (!id) return;
    if (hall.joined()) {
      btn.disabled = true;
      btn.textContent = '…';
      const r = hall.apply(await hall.call.event({ kind: 'buy', id }));
      if (r?.ok) { bought(id); hall.sync(); return; }
      renderPrizes();
      $('.sheet-status', prizeDlg).textContent = r?.offline ? s('arcade.hall_back_soon') : r?.reason === 'tickets' ? s('arcade.hall_need') : '';
      return;
    }
    const res = buy(getSave(), id);
    if (!res.ok) return;
    commit(res.save);
    bought(id);
  });

  // ---------- scoreboard ----------
  function renderBoard() {
    const save = getSave();
    const ch = dailyFor(today());
    const done = save.daily.date === today() && save.daily.done;
    $('.today-g', boardDlg).textContent = s(`arcade.${ch.game}`);
    $('.today-c', boardDlg).textContent = tpl(s(`arcade.ch_${ch.game}`), { n: fmt(ch.target) });
    $('.today-s', boardDlg).textContent = done ? `✓ ${s('arcade.done')}` : '';
    $('.best-list', boardDlg).replaceChildren(...GAMES.map((g) => {
      const div = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = s(`arcade.${g}`);
      dd.textContent = bestText(g);
      div.append(dt, dd);
      return div;
    }));
  }

  for (const d of [prizeDlg, boardDlg]) {
    $('.g-close', d).addEventListener('click', () => d.close());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  }
  let returnTo = null;
  for (const d of [prizeDlg, boardDlg]) d.addEventListener('close', () => returnTo?.focus({ preventScroll: true }));

  // ---------- the objects ----------
  let clawBusy = false;
  let catT = 0;
  const actions = {
    prizes(btn) {
      returnTo = btn;
      $('.sheet-status', prizeDlg).textContent = waiting() ? s('arcade.hall_back_soon') : '';
      renderPrizes();
      prizeDlg.showModal();
      if (waiting()) hall.sync().then(() => { if (!waiting()) $('.sheet-status', prizeDlg).textContent = ''; });
    },
    board(btn) { returnTo = btn; renderBoard(); boardDlg.showModal(); },
    async claw() {
      if (clawBusy) return;
      let res;
      if (hall.joined()) {
        clawBusy = true;
        if (await stillWaiting()) { clawBusy = false; sfx('miss'); toast(s('arcade.hall_back_soon')); return; }
        // the server rolls the claw for joined players
        const r = await hall.call.event({ kind: 'claw' });
        clawBusy = false;
        if (r?.offline) { hall.apply(r); sfx('miss'); toast(s('arcade.hall_back_soon')); return; }
        res = { ok: Boolean(r?.ok), reason: r?.reason ?? r?.error, won: r?.won ?? null, wallet: r?.wallet };
        if (!res.ok) hall.apply(r);
      } else res = playClaw(getSave(), Math.random);
      if (!res.ok) { sfx('miss'); toast(s(res.reason === 'empty' ? 'arcade.claw_empty' : 'arcade.claw_need')); return; }
      // saved now; the room catches up when the claw comes back
      if (res.wallet) commit(applyWallet(getSave(), res.wallet), false);
      else commit(res.save, false);
      clawBusy = true;
      sfx('claw');
      pan.classList.add('claw-go');
      setTimeout(() => {
        pan.classList.remove('claw-go');
        clawBusy = false;
        render();
        if (res.won) { sfx('win'); toast(tpl(s('arcade.claw_win'), { name: s(`arcade.prize_${res.won}`) })); if (res.wallet) hall.sync(); }
        else { sfx('miss'); toast(s('arcade.claw_miss')); }
      }, reduced() ? 200 : 1700);
    },
    jukebox() {
      if (musicOn() && soundOn()) { setMusic(false); toast(s('arcade.music_off')); }
      else { setSound(true); setMusic(true); sfx('coin'); toast(s('arcade.music_on')); }
      render();
    },
    async tokens() {
      if (hall.joined()) {
        if (await stillWaiting()) { sfx('miss'); toast(s('arcade.hall_back_soon')); return; }
        const r = hall.apply(await hall.call.event({ kind: 'bonus', date: today() }));
        if (r?.offline) { sfx('miss'); toast(s('arcade.hall_back_soon')); return; }
        // the server keeps the date; mirror it here so the machine stops glowing
        if (r?.ok || r?.reason === 'done') commit({ ...getSave(), bonus: today() });
        if (!r?.ok) { sfx('miss'); toast(s('arcade.bonus_done')); return; }
        sfx('coin');
        toast(tpl(s('arcade.bonus_got'), { n: fmt(BONUS) }));
        hall.sync();
        return;
      }
      const res = claimBonus(getSave(), today());
      if (!res.ok) { sfx('miss'); toast(s('arcade.bonus_done')); return; }
      commit(res.save);
      sfx('coin');
      toast(tpl(s('arcade.bonus_got'), { n: fmt(BONUS) }));
    },
    cat() {
      pan.classList.add('cat-awake');
      sfx('purr');
      toast(s('arcade.purr'));
      clearTimeout(catT);
      catT = setTimeout(() => pan.classList.remove('cat-awake'), 2600);
    },
    sign() {
      pan.dataset.sign = String((Number(pan.dataset.sign) + 1) % SIGNS);
      sfx('sign');
    },
    light(btn) {
      const off = pan.classList.toggle('dark');
      btn.setAttribute('aria-pressed', String(!off));
      sfx('switch');
    },
    poster(btn) {
      const up = btn.classList.toggle('flipped');
      btn.setAttribute('aria-pressed', String(up));
      sfx('flip');
      if (up) toast($('.tip', btn).textContent);
    },
  };
  for (const btn of $$('.obj', pan)) {
    const kind = btn.dataset.obj.startsWith('poster') ? 'poster' : btn.dataset.obj;
    btn.addEventListener('click', () => actions[kind]?.(btn));
  }

  $('.snd').addEventListener('click', () => {
    const on = !soundOn();
    setSound(on);
    if (!on) setMusic(false);
    sfx('click');
    toast(s(on ? 'arcade.sound_on' : 'arcade.sound_off'));
    render();
  });

  render();
  return { render, toast };
}
