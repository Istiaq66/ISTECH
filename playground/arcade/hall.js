// Hall of Fame UI: the "Hall of Fame" tab of the scoreboard dialog. Everyone sees the nine
// boards (collectors, tickets this week, one per game this week) and last week's top three.
// Not joined: a nickname form above them (Cloudflare Turnstile loads only when Join is
// tapped). Joined: your name, your rank, and a way to leave. All talking to the server goes
// through `hall.call`.
import { GAMES } from './core/economy.js';

const TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TABS = ['collectors', 'tickets', ...GAMES];
const $ = (sel, root) => root.querySelector(sel);

export function initHall({ dialog, hall, s, fmt, tpl, fmtTime, getSave, commit, sitekey }) {
  const tabs = $('.board-tabs', dialog);
  const tabYou = $('#tab-you', dialog);
  const tabHall = $('#tab-hall', dialog);
  const youPanel = $('.you-panel', dialog);
  const panel = $('.hall-panel', dialog);
  const out = $('.hall-out', panel);
  const meLine = $('.hall-me', panel);
  const bye = $('.hall-bye', panel);
  const form = $('.hall-form', panel);
  const nick = $('#hall-nick', panel);
  const err = $('.hall-err', panel);
  const joinBtn = $('.hall-join', panel);
  const chips = $('.hall-chips', panel);
  const list = $('.hall-list', panel);
  const msg = $('.hall-msg', panel);
  let tab = 'collectors';
  let showing = false; // the Hall tab is the selected one
  let loadId = 0;

  const enabled = Boolean(sitekey);
  tabs.hidden = !enabled;

  const tabName = (t) => s(t === 'collectors' || t === 'tickets' ? `arcade.hall_tab_${t}` : `arcade.${t}`);
  const valueText = (t, v) => {
    if (t === 'memory' && v && typeof v === 'object') return tpl(s('arcade.memory_result'), { moves: fmt(v.moves), time: fmtTime(v.ms) });
    if (t === 'collectors' || t === 'tickets') return `${fmt(v)} ${s('arcade.tickets').toLowerCase()}`;
    if (t === 'kite') return tpl(s('arcade.best_cuts'), { n: fmt(v) });
    if (t === 'dokhol') return tpl(s('arcade.best_maps'), { n: fmt(v) });
    return tpl(s('arcade.best_points'), { n: fmt(v) });
  };

  // ---------- Turnstile, loaded on first need ----------
  let tsLoad = null;
  let widget = null;
  let pending = null;
  function turnstile() {
    tsLoad ??= new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = TS_SRC;
      sc.async = true;
      sc.onload = () => resolve(window.turnstile);
      sc.onerror = () => { tsLoad = null; reject(new Error('turnstile')); };
      document.head.append(sc);
    });
    return tsLoad;
  }
  async function ensureWidget() {
    const ts = await turnstile();
    if (widget !== null) return ts;
    widget = ts.render($('.hall-ts', panel), {
      sitekey,
      execution: 'execute',
      appearance: 'interaction-only',
      language: document.documentElement.lang === 'bn' ? 'bn' : 'en',
      callback: (token) => { pending?.(token); pending = null; },
      'error-callback': () => { pending?.(null); pending = null; },
      'expired-callback': () => { pending?.(null); pending = null; },
    });
    return ts;
  }
  async function token() {
    try {
      const ts = await ensureWidget();
      return await new Promise((resolve) => {
        pending = resolve;
        ts.reset(widget);
        ts.execute(widget);
        setTimeout(() => { if (pending === resolve) { pending = null; resolve(null); } }, 60_000);
      });
    } catch {
      return null;
    }
  }

  // ---------- tabs: You | Hall of Fame ----------
  function select(which) {
    showing = which === 'hall';
    tabYou.setAttribute('aria-selected', String(!showing));
    tabHall.setAttribute('aria-selected', String(showing));
    tabYou.tabIndex = showing ? -1 : 0;
    tabHall.tabIndex = showing ? 0 : -1;
    youPanel.hidden = showing;
    panel.hidden = !showing;
    if (showing) render();
  }
  tabYou.addEventListener('click', () => select('you'));
  tabHall.addEventListener('click', () => select('hall'));
  tabs.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = showing ? tabYou : tabHall;
    select(showing ? 'you' : 'hall');
    next.focus();
  });
  dialog.addEventListener('close', () => select('you'));

  // ---------- joining ----------
  function showError(reason) {
    err.textContent = s(`arcade.hall_err_${reason}`) === `arcade.hall_err_${reason}` ? s('arcade.hall_err_error') : s(`arcade.hall_err_${reason}`);
    nick.setAttribute('aria-invalid', 'true');
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    nick.removeAttribute('aria-invalid');
    const name = nick.value.trim();
    if ([...name].length < 2) { showError('length'); nick.focus(); return; }
    joinBtn.disabled = true;
    joinBtn.textContent = s('arcade.hall_joining');
    const t = await token();
    let r;
    if (!t) r = { error: 'human' };
    else {
      const save = getSave();
      r = await hall.call.join({ nickname: name, turnstile: t, tickets: save.tickets, shelf: save.prizes });
    }
    joinBtn.disabled = false;
    joinBtn.textContent = s('arcade.hall_join');
    if (r?.id) {
      commit({ ...getSave(), hall: { id: r.id, secret: r.secret, nick: r.nick } });
      hall.apply({ wallet: r.wallet });
      nick.value = '';
      tab = 'collectors';
      render();
      hall.sync();
      chips.querySelector('[aria-pressed="true"]')?.focus();
      return;
    }
    if (r?.offline) { err.textContent = s('arcade.hall_resting'); return; }
    showError(r?.error ?? 'error');
    nick.focus();
  });

  // ---------- the boards ----------
  function row(rank, name, text, mine) {
    const li = document.createElement('li');
    if (mine) li.className = 'mine';
    const a = document.createElement('span'); a.className = 'h-rank'; a.textContent = `#${fmt(rank)}`;
    const b = document.createElement('span'); b.className = 'h-nick'; b.textContent = name;
    const c = document.createElement('span'); c.className = 'h-val'; c.textContent = text;
    li.append(a, b, c);
    return li;
  }

  async function load() {
    const id = ++loadId;
    const r = await hall.call.board(tab, hall.joined());
    if (id !== loadId || !showing) return;
    hall.apply(r?.offline ? r : {});
    if (r?.gone) { render(); return; }
    const you = $('.hall-you', panel);
    const lw = $('.hall-lw', panel);
    const last = $('.hall-last', panel);
    if (r?.offline || r?.error) {
      msg.textContent = s(r?.offline ? 'arcade.hall_resting' : 'arcade.hall_err_error');
      list.replaceChildren(); you.textContent = ''; lw.hidden = true; last.hidden = true;
      return;
    }
    const me = getSave().hall?.nick;
    msg.textContent = r.top.length ? '' : s('arcade.hall_empty');
    list.replaceChildren(...r.top.map((x, i) => row(i + 1, x.nick, valueText(tab, x.value), x.nick === me)));
    const inTop = r.top.some((x) => x.nick === me);
    you.textContent = r.me && !inTop ? `${tpl(s('arcade.hall_you_rank'), { n: fmt(r.me.rank) })} · ${valueText(tab, r.me.value)}` : '';
    const hasLast = Array.isArray(r.last) && r.last.length > 0;
    lw.hidden = !hasLast;
    last.hidden = !hasLast;
    last.replaceChildren(...(hasLast ? r.last.map((x, i) => row(i + 1, x.nick, valueText(tab, x.value), x.nick === me)) : []));
  }

  function renderChips() {
    chips.replaceChildren(...TABS.map((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.tab = t;
      b.textContent = tabName(t);
      b.setAttribute('aria-pressed', String(t === tab));
      return b;
    }));
  }
  chips.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]')?.dataset.tab;
    if (!t || t === tab) return;
    tab = t;
    for (const b of chips.children) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
    load();
  });

  // ---------- leaving ----------
  const leave = $('.hall-leave', panel);
  const leaveYes = $('.hall-leave-yes', panel);
  leave.addEventListener('click', () => { leaveYes.hidden = false; leaveYes.focus(); });
  leaveYes.addEventListener('click', async () => {
    leaveYes.disabled = true;
    const r = await hall.call.leave();
    leaveYes.disabled = false;
    if (r?.ok || r?.gone) {
      commit({ ...getSave(), hall: null });
      render();
      nick.focus();
    } else msg.textContent = s(r?.offline ? 'arcade.hall_resting' : 'arcade.hall_err_error');
  });

  function render() {
    if (!enabled || !showing) return;
    const joined = hall.joined();
    out.hidden = joined;
    meLine.hidden = !joined;
    bye.hidden = !joined;
    leaveYes.hidden = true;
    meLine.textContent = joined ? tpl(s('arcade.hall_joined_as'), { name: getSave().hall.nick }) : '';
    renderChips();
    load();
  }

  // the LED's extra line: the player's best rank on any board
  function ledText() {
    if (!enabled || !hall.joined() || !hall.ranks) return '';
    let best = null;
    for (const t of TABS) {
      const r = hall.ranks[t];
      if (Number.isInteger(r) && (best === null || r < best.r)) best = { r, t };
    }
    return best ? tpl(s('arcade.hall_led'), { n: fmt(best.r), tab: tabName(best.t) }) : '';
  }

  return { render, ledText };
}
