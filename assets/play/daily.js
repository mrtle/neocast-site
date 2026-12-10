// neocast.us/play/daily: the daily call (Dec 9 2026). One this-or-that a day, the same one for everyone; the call is
// sealed before the answer, then a streak, a running score and a line to share that gives nothing away. The questions
// are the game's own; if the life map game was played on this device its map makes the call (read only), otherwise
// the call starts from what the device and the odds say. Everything stays in this browser.
import { $, el, sleep, motion, tint, store, makeSound, copyText, dayOf, readMeta, count } from './kit.mjs?v=042d5d4f';
import { createEngine } from './engine.mjs?v=22b9b605';

const D = JSON.parse($('#solo-data').textContent);
const KEY = 'neocast.daily.v1', GAME = 'neocast.play.v1', DAY0 = new Date(2026, 11, 9).getTime();
const stage = $('[data-card]'), wrap = $('[data-stage]');
const SND = makeSound(D.sfx), sfx = (k, o) => SND.play(k, o);
const onUs = /(^|\.)neocast\.us$/i.test(location.hostname);
const SHORT = onUs ? 'neocast.us/daily' : location.host + '/play/daily', LINK = onUs ? 'https://neocast.us/daily' : location.origin + '/play/daily/';
const HIT = ['Called it.', 'That’s what I wrote down.', 'I had a feeling.', 'Right again.', 'Knew it.'];
const MISS = ['You got me.', 'Not what I wrote down.', 'Didn’t see that coming.', 'One for you.', 'Fair. I was wrong.'];
let bank, E, S, st, keyFn = null;

const today = () => dayOf(Date.now());
const midnight = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const dayNo = () => Math.max(0, Math.round((midnight(Date.now()) - DAY0) / 864e5));
// the same order for everyone: the game's this-or-thats, shuffled once with a fixed seed
function order() {
  const ids = bank.cards.filter(c => c.type === 'tt' && c.ch?.length && c.opts?.length === 2).map(c => c.id).sort();
  let s = 20261209; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids;
}
const load = () => { const d = store.get(KEY); return d && d.v === 1 && d.days ? d : { v: 1, days: {}, streak: 0, last: '' }; };
const tally = () => { const all = Object.values(st.days); return { n: all.length, h: all.filter(x => x.hit).length }; };
const last7 = () => { const out = []; for (let i = 6; i >= 0; i--) { const d = st.days[dayOf(Date.now() - i * 864e5)]; out.push(d ? (d.hit ? 'h' : 'm') : ''); } return out; };
const streakNow = () => st.last === today() || st.last === dayOf(Date.now() - 864e5) ? st.streak : 0;

// a screen that runs past the window tightens step by step (data-fit 1 to 3); on a computer, if it still doesn't fit,
// the whole screen scales down until it does (the game's rule: no scrolling on the web)
function fit(box) {
  box.removeAttribute('data-fit'); box.style.zoom = '';
  const room = () => wrap.clientHeight - stage.offsetTop - parseFloat(getComputedStyle(stage).paddingTop) - parseFloat(getComputedStyle(stage).paddingBottom) + 4;
  for (let lv = 1; lv <= 3 && box.offsetHeight > room(); lv++) box.dataset.fit = lv;
  const n = box.offsetHeight, r = room();
  if (n > r && innerWidth >= 900) box.style.zoom = String(Math.max(.7, Math.floor(r / n * 995) / 1000));
}
addEventListener('resize', () => { const b = stage.firstElementChild; if (b) fit(b); });
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (keyFn && keyFn(e.key)) e.preventDefault(); });
function paintHud() {
  const t = tally(), sc = $('[data-score]'); sc.hidden = !t.n; $('[data-score-me]').textContent = t.h; $('[data-score-you]').textContent = t.n - t.h;
  const s = streakNow(), chip = $('[data-streak]'); chip.hidden = s < 1; chip.replaceChildren(el('b', null, String(s)), document.createTextNode(s === 1 ? ' day' : ' days in a row')); chip.setAttribute('aria-label', `${s} ${s === 1 ? 'day' : 'days in a row'}`);
}
function shareLine() {
  const t = tally(), sq = last7().map(x => x === 'h' ? '🟧' : x === 'm' ? '⬛' : '⬜').join('');
  return `Can Neocast guess you? Day ${streakNow() || 1}\n${sq}\nNeocast ${t.h} · You ${t.n - t.h}`;
}

async function show() {
  const ids = order(), id = ids[dayNo() % ids.length], c = bank.cards.find(x => x.id === id);
  const date = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const call = E.leanOf(S, id) || { v: 'l', p: .5, label: c.opts[0].label, why: null };
  const done = st.days[today()]?.id === id ? st.days[today()] : null;
  const box = el('div', 'pl-in' + (motion ? ' enter' : '')); box.classList.add('pl-sealedq');
  const seal = el('p', 'pl-seal'); seal.append(el('i', 'cardback'), el('span', null, 'My call is sealed.'));
  const q = el('h1', 'pl-q', c.q); q.tabIndex = -1;
  box.append(seal, el('p', 'pl-eyebrow g', `Today’s call · ${date}`), q);
  const row = el('div', 'tt pl-body'), nodes = {};
  c.opts.forEach((o, i) => {
    const v = i ? 'r' : 'l', n = el('button', 'tt-o'); n.type = 'button'; n.dataset.v = v; n.style.setProperty('--tint', tint(o.label));
    const img = o.img || '';
    if (img.startsWith('app/')) { const sp = el('span', 'ic app'); sp.setAttribute('role', 'img'); sp.setAttribute('aria-label', o.label); appSprite(sp, img.slice(4)); n.append(el('span', 'bg'), sp, el('b', null, o.label)); }
    else { const im = new Image(); im.className = 'ic' + (img.startsWith('art/') ? ' art' : ''); im.alt = ''; im.decoding = 'async'; im.draggable = false; if (img) im.src = D.base + img + (img.startsWith('e/') ? '.webp' : ''); n.append(el('span', 'bg'), im, el('b', null, o.label)); }
    n.onclick = () => settle(v);
    row.append(n); nodes[v] = n;
  });
  const line = el('p', 'so-line'); line.setAttribute('aria-live', 'polite');
  const after = el('div'); after.dataset.after = '';
  box.append(row, line, after);
  stage.replaceChildren(box); fit(box); wrap.scrollTop = 0;
  const reveal = (rec, live) => {
    nodes[rec.pick].classList.add('sel'); nodes.l.disabled = nodes.r.disabled = true; if (rec.hit) nodes[rec.pick === 'l' ? 'r' : 'l'].classList.add('dim');
    nodes[rec.call].append(el('i', 'call-tag', 'My call'));
    seal.classList.add('open', rec.hit ? 'hit' : 'miss');
    seal.lastChild.textContent = `I called ${c.opts[rec.call === 'l' ? 0 : 1].label}.` + (rec.hit && rec.why ? ' ' + rec.why : '');
    line.textContent = live ? `${(rec.hit ? HIT : MISS)[(tally().n - 1) % 5]} I was ${Math.round(rec.p * 100)}% sure.` : rec.hit ? 'I called today’s. Come back tomorrow.' : 'You beat me today. Come back tomorrow.';
    paintHud(); results(after); fit(box);
  };
  let busy = false;
  async function settle(v) {
    if (busy || st.days[today()]?.id === id) return; busy = true;
    const y = dayOf(Date.now() - 864e5), rec = { id, pick: v, call: call.v, hit: v === call.v, p: +call.p.toFixed(2), why: call.why || '' };
    st.streak = st.last === y ? st.streak + 1 : st.last === today() ? st.streak : 1; st.last = today(); st.days[today()] = rec;
    const keys = Object.keys(st.days).sort(); if (keys.length > 400) for (const k of keys.slice(0, keys.length - 400)) delete st.days[k];
    store.set(KEY, st); count('daily_play', { hit: rec.hit ? 1 : 0, streak: st.streak });
    nodes[v].classList.add('sel'); await sleep(260);
    sfx(rec.hit ? 'hit' : 'miss'); try { navigator.vibrate?.(rec.hit ? [12, 40, 18] : 20); } catch (e) {}
    reveal(rec, true);
  }
  if (done) reveal(done, false); else q.focus({ preventScroll: true });
  keyFn = k => { if (st.days[today()]?.id === id) return false; if (k === 'ArrowLeft') { nodes.l.click(); return true; } if (k === 'ArrowRight') { nodes.r.click(); return true; } };
  paintHud();
}
// an app icon from the game's sheets (the "Spotify or Apple Music" kind of question)
function appSprite(n, key) {
  const a = E.apps.get(key); if (!a || !D.apps600) return;
  const g = bank.appGrid, per = g.cols ** 2, c = a.cell % per, inner = g.cell - 2 * g.gut, span = g.size - inner;
  n.style.backgroundImage = `url(${D.apps600[Math.floor(a.cell / per)]})`; n.style.backgroundSize = (g.size / inner * 100).toFixed(4) + '%';
  n.style.backgroundPosition = `${(((c % g.cols) * g.cell + g.gut) / span * 100).toFixed(4)}% ${((Math.floor(c / g.cols) * g.cell + g.gut) / span * 100).toFixed(4)}%`;
}
function results(host) {
  const t = tally(), s = streakNow();
  const grid = el('div', 'so-day');
  const a = el('div', 'so-stat glass'); a.append(el('small', null, 'Streak'), el('b', null, `${s} ${s === 1 ? 'day' : 'days'}`));
  const b = el('div', 'so-stat glass'), bb = el('b'); bb.append(el('span', 'g', String(t.h)), document.createTextNode(` · ${t.n - t.h}`)); b.append(el('small', null, 'Neocast · You'), bb);
  const c = el('div', 'so-stat glass'), sq = el('div', 'so-sq'); sq.setAttribute('role', 'img'); sq.setAttribute('aria-label', 'The last seven days');
  last7().forEach(x => sq.append(el('i', x))); c.append(el('small', null, 'Last 7 days'), sq);
  grid.append(a, b, c);
  const act = el('div', 'pl-actions');
  const sh = el('button', 'btn pri xl'); sh.type = 'button'; sh.dataset.share = ''; sh.append(el('span', null, 'Share'));
  sh.onclick = async () => {
    const text = shareLine(); sfx('tap2'); count('daily_share');
    if (matchMedia('(pointer:coarse)').matches && navigator.share) { try { await navigator.share({ text: text + '\n' + LINK }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    const l = sh.firstChild; if (await copyText(text + '\n' + LINK)) { l.textContent = 'Copied'; setTimeout(() => { l.textContent = 'Share'; }, 2200); } else fine.textContent = text.replace(/\n/g, ' ') + ' ' + LINK;
  };
  const more = el('a', 'btn', S.answers ? 'Back to my map' : 'Map your whole life'); more.href = '/play/'; more.dataset.more = '';
  act.append(sh, more);
  const h = Math.max(0, midnight(Date.now()) + 864e5 - Date.now()), hh = Math.floor(h / 36e5), mm = Math.floor(h % 36e5 / 6e4);
  const fine = el('p', 'pl-fine', `A new call every day. The next one is in ${hh ? hh + 'h ' : ''}${mm}m. Sharing gives nothing away: only your score. It all stays on this device.`);
  host.replaceChildren(grid, act, fine);
}

async function boot() {
  SND.wire();
  const r = await fetch(D.bank); if (!r.ok) throw Error('bank');
  bank = await r.json(); E = createEngine(bank);
  // the map from the game on this device, if there is one; otherwise a blank one with the device read
  let g = null; try { g = JSON.parse(localStorage.getItem(GAME) || 'null'); } catch (e) {}
  try { S = g && g.v === 1 && Array.isArray(g.log) && g.log.length ? E.session({ seed: g.seed, meta: g.meta || readMeta(), log: g.log }) : null; } catch (e) { S = null; }
  if (!S) S = E.session({ seed: 1, meta: readMeta() });
  st = load();
  window.__daily = { E, get S() { return S; }, get st() { return st; }, order, dayNo, shareLine };
  await show();
}
boot().catch(e => { stage.replaceChildren(el('p', 'pl-err', 'Today’s call couldn’t load. Refresh to try again.')); if (window.console) console.warn('daily', e && e.message); });
