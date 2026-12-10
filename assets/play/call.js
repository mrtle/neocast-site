// neocast.us/play/call: Call it (Dec 10 2026, a preview, not linked from anywhere yet).
// A round is seven calls. You read a person: a made-up stranger (one a day, the same for everyone) or a friend whose
// seven picks came inside a link. Neocast reads the same person with the game's engine, from the picks it has seen so
// far, and seals each call before you tap. Then the same seven for you, with Neocast calling yours, and a link that
// lets a friend read you. Nothing is uploaded: a card travels inside its link (the part after #, which browsers
// never send to a server). The life map game's save is read, never written.
import { $, el, sleep, motion, store, makeSound, copyText, dayOf, readMeta, count } from './kit.mjs?v=042d5d4f';
import { createEngine } from './engine.mjs?v=dd6282a2';

const D = JSON.parse($('#call-data').textContent);
const KEY = 'neocast.call.v1', GAME = 'neocast.play.v1', DAY0 = new Date(2026, 11, 10).getTime(), N = 7;
const stage = $('[data-card]'), wrap = $('[data-stage]');
const SND = makeSound(D.sfx), sfx = (k, o) => SND.play(k, o);
const onUs = /(^|\.)neocast\.us$/i.test(location.hostname);
const LINK = (onUs ? 'https://neocast.us' : location.origin) + '/play/call/';
let bank, C, E, PEOPLE, CARDS, st, Sme = null, R = null, keyFn = null, canSave = true;
const HIT = ['Called it.', 'That’s what I wrote down.', 'I had a feeling.', 'Knew it.'], MISS = ['You got me.', 'Didn’t see that coming.', 'One for you.', 'Not what I wrote down.'];

// ---------------------------------------------------------------- small things
const today = () => dayOf(Date.now());
const midnight = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const dayNo = () => Math.max(0, Math.round((midnight(Date.now()) - DAY0) / 864e5));
const hash = s => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const uid = () => { let s = ''; while (s.length < 6) s += Math.random().toString(36).slice(2); return s.slice(0, 6); };
const other = v => v === 'l' ? 'r' : 'l';
const hitsOf = (calls, truth) => [...truth].map((t, i) => calls[i] === t ? 'h' : 'm').join('');
const nHits = s => [...(s || '')].filter(x => x === 'h').length;
const pct = p => Math.round(p * 100);
const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
const poss = n => n + '’s';
const buzz = p => { try { navigator.vibrate?.(p); } catch (e) {} };
// a card in a link: JSON, UTF-8, base64 for addresses
const enc = o => { let s = ''; for (const x of new TextEncoder().encode(JSON.stringify(o))) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const dec = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
const ID = /^[a-z0-9]{4,12}$/;
// what a link may carry, checked before anything is shown (it is somebody else's text): u who, n first name, s which
// seven, p their picks; a reply also carries t who it answers and h how they did reading that person
function readLink() {
  const m = /[#&]c=([A-Za-z0-9_-]{8,600})/.exec(location.hash); if (!m) return null;
  try {
    const o = dec(m[1]), name = cleanName(o?.n), s = Number(o?.s);
    if (!o || o.v !== 1 || !name || !Number.isInteger(s) || s < 0 || s >= C.daily.length || !/^[lr]{7}$/.test(o.p) || !ID.test(o.u)) return { bad: true };
    const out = { u: o.u, name, s, p: o.p };
    if (typeof o.t === 'string' && ID.test(o.t) && typeof o.h === 'string' && /^[hm]{7}$/.test(o.h)) { out.t = o.t; out.h = o.h; }
    return out;
  } catch (e) { return { bad: true }; }
}
const linkFor = o => LINK + '#c=' + enc({ v: 1, ...o });
const clearHash = () => { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} };

// ---------------------------------------------------------------- what this browser keeps
const blank = () => ({ v: 1, u: uid(), name: '', days: {}, sets: {}, seen: {}, friends: {}, log: [], streak: 0, last: '', rec: { w: 0, l: 0, t: 0 }, cur: null });
function load() {
  const d = store.get(KEY);
  if (!d || d.v !== 1 || !ID.test(d.u || '')) return blank();
  for (const [k, v] of Object.entries(blank())) if (d[k] == null || typeof d[k] !== typeof v) d[k] = v;
  d.name = cleanName(d.name);
  return d;
}
function save() {
  const keys = Object.keys(st.days).sort(); if (keys.length > 400) for (const k of keys.slice(0, keys.length - 400)) delete st.days[k];
  if (st.log.length > 600) st.log = st.log.slice(-600);
  canSave = store.set(KEY, st) && canSave;
}
const streakNow = () => st.last === today() || st.last === dayOf(Date.now() - 864e5) ? st.streak : 0;
const cardOf = id => CARDS.get(id);
const person = id => PEOPLE.get(id);
const dailyId = (n = dayNo()) => C.daily[n % C.daily.length];

// ---------------------------------------------------------------- Neocast's calls (the game's engine)
// about you: the map from the life map game on this device if there is one (read only), then every pick you have
// made here. Built once, then it learns as you tap.
function mySession() {
  if (Sme) return Sme;
  let g = null; try { g = JSON.parse(localStorage.getItem(GAME) || 'null'); } catch (e) {}
  const meta = readMeta();
  try { Sme = g && g.v === 1 && Array.isArray(g.log) && g.log.length ? E.session({ seed: g.seed, meta: g.meta || meta, log: g.log }) : null; } catch (e) { Sme = null; }
  if (!Sme) Sme = E.session({ seed: 1, meta });
  for (const e of st.log) { const c = cardOf(e.c); if (c && (e.v === 'l' || e.v === 'r')) try { E.answer(Sme, c, e.v, { ms: 0 }); } catch (err) {} }
  return Sme;
}
const hasMap = () => { try { const g = JSON.parse(localStorage.getItem(GAME) || 'null'); return !!(g && g.v === 1 && Array.isArray(g.log) && g.log.length); } catch (e) { return false; } };
// about anyone else: a blank read (no device, no hour), fed only that person's picks as they are revealed
const freshSession = () => E.session({ seed: 7, meta: {} });
// the call itself. When the engine has nothing to go on (50%), it says so and flips a coin: the same coin for
// everyone on the same question about the same person.
function callFrom(S, id, salt) {
  const c = E.leanOf(S, id);
  if (!c || c.p < .505) return { v: rng(hash(salt + '|' + id))() < .5 ? 'l' : 'r', p: .5, coin: true };
  return { v: c.v, p: Math.min(.99, c.p), why: c.why || '' };
}
function callMe(id) {
  const S = mySession();
  // something you already answered (here or in the life map game) isn't a guess: it remembers
  for (let i = S.log.length - 1; i >= 0; i--) { const e = S.log[i]; if (e.c === id && (e.v === 'l' || e.v === 'r')) return { v: e.v, p: 1, mem: true }; }
  return callFrom(S, id, 'me|' + st.u);
}

// ---------------------------------------------------------------- pictures
function appSprite(n, key) {
  const a = E.apps.get(key); if (!a || !D.apps600) return;
  const g = bank.appGrid, per = g.cols ** 2, c = a.cell % per, inner = g.cell - 2 * g.gut, span = g.size - inner;
  n.style.backgroundImage = `url(${D.apps600[Math.floor(a.cell / per)]})`; n.style.backgroundSize = (g.size / inner * 100).toFixed(4) + '%';
  n.style.backgroundPosition = `${(((c % g.cols) * g.cell + g.gut) / span * 100).toFixed(4)}% ${((Math.floor(c / g.cols) * g.cell + g.gut) / span * 100).toFixed(4)}%`;
}
function art(o, cls = 'ic') {
  const img = o.img || '';
  if (img.startsWith('app/')) { const sp = el('span', cls + ' app'); sp.setAttribute('role', 'img'); sp.setAttribute('aria-label', o.label); appSprite(sp, img.slice(4)); return sp; }
  const im = new Image(); im.className = cls; im.alt = ''; im.decoding = 'async'; im.draggable = false; if (img) im.src = D.base + img + '.webp';
  return im;
}
function avatar(who, cls = '') {
  if (who.img) { const im = new Image(); im.className = 'ci-av ' + cls; im.alt = ''; im.decoding = 'async'; im.draggable = false; im.src = D.base + who.img + '.webp'; return im; }
  const s = el('span', 'ci-av letter ' + cls, (who.name || '?').trim().charAt(0).toUpperCase()); s.setAttribute('aria-hidden', 'true'); return s;
}
const squares = (hits, by) => { const sq = el('div', 'ci-sq'); for (let i = 0; i < N; i++) { const n = el('i', hits?.[i] === 'h' ? by : ''); n.style.setProperty('--k', i); sq.append(n); } return sq; };
const emoji = (hits, by) => [...hits].map(x => x === 'h' ? (by === 'nc' ? '⬛' : '🟧') : '⬜').join('');

// ---------------------------------------------------------------- the strip above the card
function paintHud() {
  const sc = $('[data-score]'), inRound = !!R && R.phase !== 'end' && !!ui;
  sc.hidden = !inRound;
  if (inRound) {
    const me = R.phase === 'me', [la, a, sep, b, lb] = sc.children;
    const set = (n, v) => { v = String(v); if (n.textContent !== v) { n.textContent = v; if (motion && v !== '0') { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); } } };
    // reading someone: You 3 · 2 Neocast. Your own seven: Neocast 3 of 5.
    sc.classList.toggle('me', me); a.hidden = sep.hidden = me;
    la.textContent = me ? 'Neocast' : 'You'; lb.textContent = me ? `of ${R.me.length}` : 'Neocast';
    if (!me) set(a, nHits(hitsOf(R.calls, R.truth.slice(0, R.calls.length))));
    set(b, me ? nHits(R.ncMeHits) : R.nc.filter((c, i) => c.v === R.truth[i]).length);
    sc.setAttribute('aria-label', me ? `Neocast called ${b.textContent} of ${R.me.length}` : `You ${a.textContent}, Neocast ${b.textContent}`);
  }
  const s = streakNow(), chip = $('[data-streak]'); chip.hidden = inRound || s < 1;
  chip.replaceChildren(el('b', null, String(s)), document.createTextNode(s === 1 ? ' day' : ' days in a row')); chip.setAttribute('aria-label', `${s} ${s === 1 ? 'day' : 'days in a row'}`);
}
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.ci-sheet')) return; if (keyFn && keyFn(e.key)) e.preventDefault(); });
const fits = () => wrap.classList.toggle('ci-scroll', stage.offsetTop + stage.offsetHeight > wrap.clientHeight + 2);
addEventListener('resize', () => { if (ui && R && R.phase !== 'end') fits(); });
function show(box) { stage.replaceChildren(box); wrap.scrollTop = 0; paintHud(); }

// ---------------------------------------------------------------- a round
// kind: daily (today's stranger), practice (another stranger) or friend (a card from a link)
function newRound(kind, o) {
  const p = kind === 'friend' ? person(C.daily[o.s]) : person(o.id);
  const r = rng(hash((kind === 'friend' ? o.u + '|' : '') + p.id + '|side'));
  return {
    kind, setKey: p.id, ids: p.set, truth: kind === 'friend' ? o.p : p.picks, phase: 'read', i: 0,
    who: kind === 'friend' ? { name: o.name } : p, friend: kind === 'friend' ? o : null,
    flip: p.set.map(() => r() < .5),   // which side each option sits on: the same for everyone, never a tell
    calls: [], nc: [], me: [], ncMe: [], ncMeHits: '', Sx: freshSession(), day: today(), busy: false,
  };
}
function keep() {
  if (!R || R.phase === 'end') { st.cur = null; save(); return; }
  st.cur = { kind: R.kind, id: R.kind === 'friend' ? null : R.who.id, friend: R.friend, day: R.day, phase: R.phase, calls: R.calls.join(''), nc: R.nc, me: R.me.join(''), ncMe: R.ncMe };
  save();
}
function resume() {
  const c = st.cur; if (!c || !['daily', 'practice', 'friend'].includes(c.kind)) return false;
  try {
    if (c.kind === 'daily' && (c.day !== today() || c.id !== dailyId())) return false;
    if (c.kind === 'friend' && !(c.friend && /^[lr]{7}$/.test(c.friend.p) && C.daily[c.friend.s])) return false;
    if (c.kind !== 'friend' && !person(c.id)) return false;
    R = newRound(c.kind, c.kind === 'friend' ? c.friend : { id: c.id });
    R.day = c.day || today();
    R.calls = [...String(c.calls || '')].filter(x => x === 'l' || x === 'r').slice(0, N); R.nc = (Array.isArray(c.nc) ? c.nc : []).slice(0, R.calls.length);
    if (R.nc.length !== R.calls.length || R.nc.some(x => !x || (x.v !== 'l' && x.v !== 'r'))) return false;
    R.calls.forEach((_, i) => E.answer(R.Sx, cardOf(R.ids[i]), R.truth[i], { ms: 0 }));
    R.i = R.calls.length;
    if (c.phase === 'me') {
      if (R.calls.length < N) return false;
      R.phase = 'me'; R.me = [...String(c.me || '')].filter(x => x === 'l' || x === 'r').slice(0, N); R.ncMe = (Array.isArray(c.ncMe) ? c.ncMe : []).slice(0, R.me.length);
      if (R.ncMe.length !== R.me.length) return false;
      R.ncMeHits = R.me.map((v, i) => R.ncMe[i]?.v === v ? 'h' : 'm').join(''); R.i = R.me.length;
      if (R.i >= N) { finishMe(true); return true; }
    } else if (R.i >= N) { finishRead(true); return true; }
    mount(); return true;
  } catch (e) { R = null; return false; }
}

let ui = null;
function mount() {
  const me = R.phase === 'me', who = R.who;
  const box = el('div', 'ci ci-round' + (motion ? ' enter' : '')); box.dataset.phase = R.phase; box.dataset.kind = R.kind;
  const head = el('div', 'ci-who'), idn = el('div', 'ci-id');
  idn.append(el('p', 'ci-eye', me ? 'Now you' : R.kind === 'friend' ? 'From a friend' : R.kind === 'daily' ? (dayNo() >= C.daily.length ? 'Today’s stranger · back again' : 'Today’s stranger · made up') : 'A stranger · made up'));
  idn.append(el('p', 'ci-name', me ? (st.name || 'Your seven') : who.age ? `${who.name}, ${who.age}` : who.name));
  head.append(avatar(me ? { img: 'p/you' } : who), idn);
  const facts = el('ul', 'ci-facts');
  if (me) facts.append(el('li', null, 'Neocast seals a call on each one before you tap.'));
  else if (who.facts) for (const f of who.facts) facts.append(el('li', null, f));
  else facts.append(el('li', null, `You know ${who.name}. Neocast only sees the picks as they turn over.`));
  const trail = el('div', 'ci-trail'); trail.setAttribute('role', 'img');
  for (let i = 0; i < N; i++) trail.append(el('i'));
  const q = el('h1', 'ci-q'); q.tabIndex = -1;
  const opts = el('div', 'ci-opts');
  const line = el('p', 'ci-line'); line.setAttribute('aria-live', 'polite');
  const bar = el('div', 'ci-bar'), seal = el('p', 'pl-seal ci-seal'), next = el('button', 'btn pri xl ci-next'); next.type = 'button'; next.dataset.next = '';
  seal.append(el('i', 'cardback'), el('span'));
  const slot = el('div', 'ci-slot'); slot.append(seal, line);
  bar.append(next);
  // two groups: on a phone they flow as one column (display: contents); on a computer and on a phone on its side
  // they are two columns, who you're reading beside the call
  const side = el('div', 'ci-side'), game = el('div', 'ci-game'); side.append(head, facts, trail); game.append(q, opts, slot, bar);
  box.append(side, game);
  ui = { box, trail, q, opts, line, seal, next, nodes: {} };
  show(box); paint();
}
function paintTrail() {
  const me = R.phase === 'me', done = me ? R.me.length : R.calls.length; let h = 0;
  [...ui.trail.children].forEach((n, i) => {
    n.className = ''; n.replaceChildren();
    if (i < done) {
      const c = cardOf(R.ids[i]), v = me ? R.me[i] : R.truth[i], hit = me ? R.ncMe[i].v === v : R.calls[i] === v;
      n.className = hit ? (me ? 'n' : 'h') : 'x'; if (hit) h++; n.append(art(c.opts[v === 'l' ? 0 : 1], 'ti'));
    } else if (i === done) n.className = 'now';
  });
  ui.trail.setAttribute('aria-label', me ? `Neocast called ${h} of ${done} so far` : `You called ${h} of ${done} so far`);
}
function paint() {
  const me = R.phase === 'me', i = R.i, id = R.ids[i], c = cardOf(id), who = R.who;
  // Neocast's call is made now, before the tap
  R.pend = me ? callMe(id) : callFrom(R.Sx, id, (R.friend ? R.friend.u : who.id));
  clearTimeout(R.auto); ui.box.classList.remove('hit', 'miss', 'shown');
  ui.q.textContent = c.q;
  const order = R.flip[i] ? ['r', 'l'] : ['l', 'r']; ui.nodes = {};
  ui.opts.replaceChildren(...order.map(v => {
    const o = c.opts[v === 'l' ? 0 : 1], n = el('button', 'ci-o'); n.type = 'button'; n.dataset.v = v;
    n.append(el('span', 'bg'), art(o), el('b', null, o.label));
    n.onclick = () => me ? settleMe(v) : settle(v);
    ui.nodes[v] = n; return n;
  }));
  if (motion) { ui.q.classList.remove('in'); ui.opts.classList.remove('in'); void ui.q.offsetWidth; ui.q.classList.add('in'); ui.opts.classList.add('in'); }
  let hint = '';
  if (me) hint = i === 0 ? 'Tap yours. Its call is already sealed.' : '';
  else if (i === 0) hint = `Call ${poss(who.name)} pick.`;
  else if (i === N - 1) { const a = nHits(hitsOf(R.calls, R.truth)), b = R.nc.filter((c, k) => c.v === R.truth[k]).length, d = Math.abs(a - b); hint = 'Last call. ' + (d === 0 ? `Tied at ${a}.` : `${a > b ? 'You lead' : 'Neocast leads'} by ${d === 1 ? 'one' : d}.`); }
  ui.line.replaceChildren(hint); ui.line.classList.toggle('hint', !!hint);
  fits();
  ui.seal.lastChild.textContent = R.pend.mem ? 'Sealed. Neocast remembers this.' : R.pend.coin ? 'Sealed. It’s a coin flip.' : `Sealed. Neocast is ${pct(R.pend.p)}% sure.`;
  ui.next.onclick = null; ui.next.textContent = i < N - 1 ? 'Next' : me ? 'See what it got' : 'See the score';
  paintTrail(); paintHud();
  keyFn = k => {
    const open = ui.box.classList.contains('shown');
    if (!open && (k === 'ArrowLeft' || k === 'ArrowRight')) { ui.nodes[order[k === 'ArrowLeft' ? 0 : 1]].click(); return true; }
    if (open && (k === 'Enter' || k === ' ' || k === 'ArrowRight')) { ui.next.click(); return true; }
    return false;
  };
  ui.q.focus({ preventScroll: true });
}
const tag = (n, cls, text) => n.append(el('i', 'ci-tag ' + cls, text));
const sr = text => el('span', 'ci-sr', text);   // said to a screen reader, not shown: the tags and rings carry it for the eye
// you called someone's pick
async function settle(v) {
  if (R.busy || R.calls.length > R.i) return; R.busy = true;
  const i = R.i, c = cardOf(R.ids[i]), truth = R.truth[i], call = R.pend, hit = v === truth, who = R.who, n = ui.nodes;
  if (i === 0 && !R.calls.length) count('call_start', { kind: R.kind });
  n.l.disabled = n.r.disabled = true; n[v].classList.add('sel'); tag(n[v], 'you', 'You'); sfx('pick'); ui.line.replaceChildren(); ui.line.classList.remove('hint');
  await sleep(260);
  R.calls[i] = v; R.nc[i] = { v: call.v, p: +call.p.toFixed(2), ...(call.coin ? { coin: 1 } : {}) };
  n[truth].classList.add('true'); n[other(truth)].classList.add('dim'); n[truth].append(el('i', 'ci-true', poss(who.name) + ' pick'));
  ui.box.classList.add(hit ? 'hit' : 'miss'); sfx(hit ? 'hit' : 'miss'); buzz(hit ? [12, 40, 18] : 24);
  paintTrail(); paintHud();
  await sleep(340);
  tag(n[call.v], 'nc', 'Neocast'); paintHud();
  let run = 0; for (let k = i; k >= 0 && R.calls[k] === R.truth[k]; k--) run++;
  const tl = c.opts[truth === 'l' ? 0 : 1].label;
  ui.line.replaceChildren(sr(`${hit ? 'You called it' : 'You missed'}: ${tl}. Neocast ${call.v === truth ? 'called it' : 'missed'}. `), ...(run >= 3 ? [el('b', 'ci-run', `${run} in a row.`), ' '] : []), who.lines ? who.lines[i] : `${who.name} picked ${tl}${/[.?!]$/.test(tl) ? '' : '.'}`);
  fits();
  ui.box.classList.add('shown');
  E.answer(R.Sx, c, truth, { ms: 0 });   // Neocast learns this person's pick for its next call
  keep();
  ui.next.onclick = () => { if (R.busy || R.i !== i) return; sfx('tap'); R.i = i + 1; if (R.i >= N) finishRead(); else paint(); };
  R.busy = false;
  if (matchMedia('(pointer:fine)').matches) ui.next.focus({ preventScroll: true });
}
// your own pick, with Neocast's call on you already sealed
async function settleMe(v) {
  if (R.busy || R.me.length > R.i) return; R.busy = true;
  const i = R.i, id = R.ids[i], c = cardOf(id), call = R.pend, hit = call.v === v, n = ui.nodes;
  n.l.disabled = n.r.disabled = true; n[v].classList.add('sel'); tag(n[v], 'you', 'You'); sfx('pick'); ui.line.replaceChildren(); ui.line.classList.remove('hint');
  await sleep(240);
  R.me[i] = v; R.ncMe[i] = { v: call.v, p: +call.p.toFixed(2), ...(call.coin ? { coin: 1 } : {}), ...(call.mem ? { mem: 1 } : {}) }; R.ncMeHits += hit ? 'h' : 'm';
  tag(n[call.v], 'nc', 'Neocast');
  ui.box.classList.add(hit ? 'hit' : 'miss', 'shown'); sfx(hit ? 'hit' : 'tap2'); buzz(hit ? [12, 40, 18] : 14);
  const k = R.ncMeHits.length - 1, said = hit ? (call.mem ? 'You told me this before. I kept it.' : call.coin ? 'Called it, on a coin flip.' : call.why ? `Called it. ${call.why}` : HIT[k % HIT.length])
    : call.mem ? 'You changed your mind. Noted.' : call.coin ? 'A coin flip. Wrong side.' : MISS[k % MISS.length];
  ui.line.replaceChildren(el('b', 'ci-who-says', 'Neocast: '), said);
  // it learns your pick; the next call is made from it
  try { E.answer(mySession(), c, v, { ms: 0 }); } catch (e) {}
  st.log.push({ c: id, v });
  paintTrail(); paintHud();
  keep();
  const go = () => { clearTimeout(R.auto); if (R.busy || R.phase !== 'me' || R.i !== i) return; R.i = i + 1; if (R.i >= N) finishMe(); else paint(); };
  ui.next.onclick = () => { sfx('tap'); go(); };
  R.busy = false;
  if (motion && i < N - 1) R.auto = setTimeout(go, 1500);
  if (matchMedia('(pointer:fine)').matches) ui.next.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- the score
function finishRead(again) {
  const mine = hitsOf(R.calls, R.truth), nc = R.nc.map((c, i) => c.v === R.truth[i] ? 'h' : 'm').join('');
  R.mine = mine; R.ncHits = nc; R.phase = 'end';
  if (!again) {
    const a = nHits(mine), b = nHits(nc);
    if (R.kind === 'daily' && !st.days[R.day]) {
      const y = dayOf(new Date(R.day + 'T12:00:00').getTime() - 864e5);
      st.streak = st.last === y ? st.streak + 1 : st.last === R.day ? st.streak : 1; st.last = R.day;
      st.days[R.day] = { n: dayNo(), who: R.who.id, mine, nc };
      st.rec[a > b ? 'w' : a < b ? 'l' : 't']++;
    }
    if (R.kind !== 'friend') st.seen[R.who.id] = { mine, nc };
    else { const f = (st.friends[R.friend.u] ||= { name: R.friend.name, sets: {} }); f.name = R.friend.name; f.sets[R.setKey] = { ...(f.sets[R.setKey] || {}), theirs: R.friend.p, mine, nc, ...(R.friend.h && R.friend.t === st.u ? { back: R.friend.h } : {}) }; }
    count('call_read', { kind: R.kind, you: a, nc: b });
  }
  st.cur = null; save();
  showEnd(true);
}
function startMe() {
  R.phase = 'me'; R.i = 0; R.me = []; R.ncMe = []; R.ncMeHits = ''; sfx('start'); count('call_me');
  mount(); keep();
}
function finishMe(again) {
  R.phase = 'end';
  if (!again || !st.sets[R.setKey]) st.sets[R.setKey] = { me: R.me.join(''), nc: R.ncMeHits };
  if (R.kind === 'daily' && st.days[R.day]) st.days[R.day].me = 1;
  R.mine ||= hitsOf(R.calls, R.truth); R.ncHits ||= R.nc.map((c, i) => c.v === R.truth[i] ? 'h' : 'm').join('');
  st.cur = null; save();
  showEnd(false, true);
}
function row(label, hits, by) {
  const r = el('div', 'ci-row ' + by); r.append(el('span', null, label), squares(hits, by), el('b', null, String(nHits(hits))));
  r.setAttribute('role', 'img'); r.setAttribute('aria-label', `${label}: ${nHits(hits)} of ${N}`);
  return r;
}
const splitLast = (text, cls) => { const h = el('h1', cls), w = text.split(' '), k = Math.max(1, w.length - 2); h.append(w.slice(0, k).join(' ') + ' ', el('span', 'ci-g', w.slice(k).join(' '))); return h; };
function untilNext() { const h = Math.max(0, midnight(Date.now()) + 864e5 - Date.now()), hh = Math.floor(h / 36e5), mm = Math.floor(h % 36e5 / 6e4); return hh || mm ? `${hh ? hh + 'h ' : ''}${mm}m` : 'under a minute'; }
// who is left to read right now: the regulars first, then strangers from earlier days
function nextPerson() {
  const n = dayNo(), earlier = []; for (let k = 1; k < C.daily.length && k <= n; k++) earlier.push(dailyId(n - k));
  return [...C.practice, ...earlier].find(id => !st.seen[id] && id !== dailyId()) || null;
}
function showEnd(fresh, afterMe) {
  const who = R.who, fr = R.kind === 'friend', a = nHits(R.mine), b = nHits(R.ncHits), card = st.sets[R.setKey];
  const box = el('div', 'ci ci-end' + (motion ? ' enter' : '')); box.dataset.kind = R.kind; box.dataset.res = a > b ? 'w' : a < b ? 'l' : 't';
  const date = new Date(midnight(Date.now())).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  box.append(el('p', 'pl-eyebrow g', fr ? `${poss(who.name)} seven` : R.kind === 'daily' ? `Call it #${dayNo() + 1} · ${date}` : 'Another stranger'));
  const verdict = fr
    ? (a > b ? `You know ${who.name} better than Neocast.` : a < b ? `Neocast read ${who.name} better than you.` : `You and Neocast tied on ${who.name}.`)
    : (a === N && a > b ? 'Seven for seven. A perfect read.' : a - b === 1 ? 'You beat Neocast by one.' : a > b ? 'You out-read Neocast.'
      : b - a === 1 ? 'So close. Neocast by one.' : a < b ? 'Neocast out-read you.' : 'Dead even with Neocast.');
  const h = splitLast(verdict, 'ci-verdict'); h.tabIndex = -1;
  const board = el('div', 'ci-board glass');
  board.append(row(`You read ${who.name}`, R.mine, 'you'), row(`Neocast read ${who.name}`, R.ncHits, 'nc'));
  if (card) board.append(row('Neocast read you', card.nc, 'nc'));
  const back = fr && R.friend.h && R.friend.t === st.u ? R.friend.h : fr ? st.friends[R.friend.u]?.sets?.[R.setKey]?.back : null;
  if (back) board.append(row(`${who.name} read you`, back, 'them'));
  box.append(h, board);
  const notes = el('p', 'ci-notes');
  if (fr && card) { const same = [...card.me].filter((v, i) => v === R.truth[i]).length; notes.append(el('span', null, `You two match on ${same} of ${N}.`)); }
  if (back) { const d = a - nHits(back); notes.append(el('span', null, d > 0 ? `You read ${who.name} better than ${who.name} read you.` : d < 0 ? `${who.name} read you better than you read ${who.name}.` : 'You read each other equally well.')); }
  if (R.kind === 'daily') notes.append(el('span', null, `All time: you ${st.rec.w}, Neocast ${st.rec.l}${st.rec.t ? `, tied ${st.rec.t}` : ''}.`));
  if (notes.childNodes.length) box.append(notes);
  const act = el('div', 'pl-actions ci-actions');
  const btn = (cls, label, fn, hook) => { const x = el('button', 'btn ' + cls); x.type = 'button'; x.append(el('span', null, label)); x.onclick = fn; if (hook) x.dataset[hook] = ''; act.append(x); return x; };
  const np = nextPerson(), todayDone = !!st.days[today()], prac = R.kind === 'practice';
  if (prac) {
    if (np) btn('pri xl', 'Read another', () => startPerson(np, 'practice'), 'more');
    btn(np ? '' : 'pri xl', todayDone ? 'Today’s score' : 'Today’s stranger', () => todayDone ? showDone() : startPerson(dailyId(), 'daily'), 'today');
  } else {
    if (!card) btn('pri xl', 'Now it reads you', startMe, 'me');
    else btn('pri xl', fr ? (back ? `Send ${who.name} the score` : `Send yours to ${who.name}`) : 'Dare a friend', e => dare(e.currentTarget), 'dare');
    if (fr && !todayDone) btn('', 'Today’s stranger', () => startPerson(dailyId(), 'daily'), 'today');
    else if (np) btn('', 'Read another', () => startPerson(np, 'practice'), 'more');
  }
  box.append(act);
  const fine = el('p', 'pl-fine'); fine.dataset.fine = '';
  fine.textContent = (prac ? 'A stranger from the regulars. Today’s is the one that counts for your streak.' : !card ? (fr ? `Seven picks of your own, and Neocast calls each one. Then ${who.name} can read you back.` : 'Seven picks of your own. Neocast calls each one, and then a friend can.')
    : fr ? (back ? `Your link carries how you did, so ${who.name} sees both scores.` : `Your link carries your seven picks and how you did. ${who.name} gets to read you.`) : 'Your link carries your seven picks. Whoever opens it reads you.')
    + ` A new stranger in ${untilNext()}.` + (canSave ? '' : ' This browser won’t keep your streak.');
  box.append(fine);
  if (R.kind === 'daily' && card) { const a2 = el('a', 'ci-more', hasMap() ? 'Your map from the life map game helped it read you.' : 'It reads you better the more it knows. Map your life.'); a2.href = '/play/'; a2.dataset.map = ''; box.append(a2); }
  R.phase = 'end'; keyFn = null; show(box);
  if (fresh || afterMe) { sfx(afterMe ? 'done' : a > b ? 'reward' : 'reveal'); if (fresh && a > b) buzz([14, 50, 14, 50, 26]); }
  if (fresh && a > b && motion) {
    // a burst over the gradient words, in a layer the size of the screen so nothing it throws can widen the page
    const rs = (h.querySelector('.ci-g') || h).getClientRects(), rc = rs[rs.length - 1];
    const burst = el('div', 'ci-burst'); burst.setAttribute('aria-hidden', 'true');
    burst.style.setProperty('--x', (rc.left + rc.width / 2).toFixed(0) + 'px'); burst.style.setProperty('--y', (rc.top + rc.height / 2).toFixed(0) + 'px');
    const cols = ['#FD9013', '#FD3155', '#E409CF', '#4315FF'], r = rng(hash(R.setKey + a));
    for (let k = 0; k < 18; k++) { const d = el('i'); d.style.setProperty('--a', (k * 20 + r() * 14).toFixed(0) + 'deg'); d.style.setProperty('--d', (60 + r() * 100).toFixed(0) + 'px'); d.style.setProperty('--c', cols[k % 4]); d.style.setProperty('--w', (6 + r() * 6).toFixed(0) + 'px'); burst.append(d); }
    document.body.append(burst); setTimeout(() => burst.remove(), 1400);
  }
  h.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- the dare: your seven, inside a link
function askName() {
  return new Promise(res => {
    const back = document.activeElement, sheet = el('div', 'ci-sheet'), form = el('form', 'ci-sheet-in');
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Your first name');
    const inp = el('input', 'so-input'); inp.type = 'text'; inp.maxLength = 20; inp.autocomplete = 'given-name'; inp.setAttribute('autocapitalize', 'words'); inp.enterKeyHint = 'done'; inp.placeholder = 'Your first name'; inp.setAttribute('aria-label', 'Your first name'); inp.value = st.name || '';
    const go = el('button', 'btn pri xl'); go.type = 'submit'; go.append(el('span', null, 'Make my link'));
    const x = el('button', 'btn plain'); x.type = 'button'; x.textContent = 'Not now';
    form.append(el('h3', null, 'Whose seven are these?'), el('p', 'pl-fine', 'A first name, so they know who they’re reading. It travels inside the link, nowhere else.'), inp, go, x);
    sheet.append(form); document.body.append(sheet);
    const close = v => { sheet.remove(); back?.focus?.({ preventScroll: true }); res(v); };
    form.onsubmit = e => { e.preventDefault(); const n = cleanName(inp.value); if (!n) { inp.focus(); return; } close(n); };
    x.onclick = () => close(null); sheet.addEventListener('pointerdown', e => { if (e.target === sheet) close(null); });
    sheet.addEventListener('keydown', e => { if (e.key === 'Escape') close(null); });
    setTimeout(() => inp.focus(), 30);
  });
}
function dareText() {
  const who = R.who, a = nHits(R.mine), b = nHits(R.ncHits);
  if (R.kind === 'friend') {
    const back = R.friend.h && R.friend.t === st.u ? R.friend.h : st.friends[R.friend.u]?.sets?.[R.setKey]?.back;
    if (!back) return `I read you ${a} of ${N}. ${emoji(R.mine)}\nYour turn. Read me:`;
    const c = nHits(back); return `I read you ${a} of ${N}. ${emoji(R.mine)}\nYou read me ${c}. ${a > c ? 'This one is mine.' : a < c ? 'This one is yours.' : 'Dead even.'}`;
  }
  return `Call it #${dayNo() + 1}: ${who.name}\nMe ${emoji(R.mine)} ${a}\nNeocast ${emoji(R.ncHits, 'nc')} ${b}\nNow read me:`;
}
async function dare(btn) {
  const card = st.sets[R.setKey]; if (!card) return startMe();
  const label = btn.firstChild, was = label.textContent, say = t => { label.textContent = t; setTimeout(() => { label.textContent = was; }, 2400); };
  let name = st.name;
  if (!name) { name = await askName(); if (!name) return; st.name = name; save(); }
  const o = { u: st.u, n: name, s: C.daily.indexOf(R.setKey), p: card.me }; if (o.s < 0) return;
  if (R.kind === 'friend') { o.t = R.friend.u; o.h = R.mine; }
  const url = linkFor(o), full = dareText() + '\n' + url;
  sfx('tap2'); count('call_dare', { kind: R.kind });
  if (matchMedia('(pointer:coarse)').matches && navigator.share) { try { await navigator.share({ text: full }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  if (await copyText(full)) say('Link copied'); else { const f = $('[data-fine]'); if (f) { f.textContent = full; f.classList.add('sel'); } }
}

// ---------------------------------------------------------------- arriving
function startPerson(id, kind) {
  if (kind === 'daily' && st.days[today()]?.who === id) return showDone();
  R = newRound(kind, { id }); sfx('start'); mount(); keep();
}
// today's is already played: the score again
function showDone() {
  const d = st.days[today()], p = person(d?.who);
  if (!p) { delete st.days[today()]; return startPerson(dailyId(), 'daily'); }
  R = newRound('daily', { id: p.id }); R.mine = d.mine; R.ncHits = d.nc; R.phase = 'end';
  showEnd(false);
}
function showIntro(P) {
  const mineId = P.u === st.u, f = st.friends[P.u]?.sets?.[C.daily[P.s]], reply = P.h && P.t === st.u;
  const box = el('div', 'ci ci-intro' + (motion ? ' enter' : ''));
  if (mineId) {
    box.append(el('p', 'pl-eyebrow g', 'Your own link'), splitLast('This one is yours to send.', 'ci-verdict'), el('p', 'ci-lead', 'It carries your seven picks. Whoever opens it gets to read you.'));
    const act = el('div', 'pl-actions ci-actions'), go = el('button', 'btn pri xl'); go.type = 'button'; go.append(el('span', null, 'Today’s stranger')); go.onclick = () => { clearHash(); begin(); }; act.append(go); box.append(act);
    return show(box);
  }
  box.append(avatar({ name: P.name }, 'big'));
  box.append(el('p', 'pl-eyebrow g', reply ? `${P.name} read you` : 'A dare'));
  if (reply) {
    box.append(splitLast(`${P.name} called ${nHits(P.h)} of your seven.`, 'ci-verdict'));
    const b = el('div', 'ci-board glass'); b.append(row(`${P.name} read you`, P.h, 'them')); box.append(b);
  } else box.append(splitLast(`${P.name} dares you to read them.`, 'ci-verdict'));
  box.append(el('p', 'ci-lead', f?.mine ? `You already read ${P.name} on these seven.` : `Seven calls on ${poss(P.name)} picks. Neocast calls them too.`));
  const act = el('div', 'pl-actions ci-actions'), go = el('button', 'btn pri xl'); go.type = 'button'; go.dataset.start = '';
  go.append(el('span', null, f?.mine ? 'See the score' : reply ? `Now read ${P.name}` : `Read ${P.name}`));
  go.onclick = () => {
    clearHash(); count('call_open', { reply: reply ? 1 : 0 });
    if (reply) { const g = (st.friends[P.u] ||= { name: P.name, sets: {} }); g.name = P.name; g.sets[C.daily[P.s]] = { ...(g.sets[C.daily[P.s]] || {}), back: P.h }; save(); }
    if (f?.mine) { R = newRound('friend', P); R.mine = f.mine; R.ncHits = f.nc; R.phase = 'end'; return showEnd(false); }
    R = newRound('friend', P); sfx('start'); mount(); keep();
  };
  act.append(go); box.append(act, el('p', 'pl-fine', `${poss(P.name)} picks came inside the link. Nothing was uploaded.`));
  R = null; keyFn = k => { if (k === 'Enter') { go.click(); return true; } return false; }; show(box);
}
function begin() {
  if (resume()) return;
  if (st.days[today()]) return showDone();
  startPerson(dailyId(), 'daily');
}
async function boot() {
  SND.wire();
  const [rb, rc] = await Promise.all([fetch(D.bank), fetch(D.content)]); if (!rb.ok || !rc.ok) throw Error('data');
  bank = await rb.json(); C = await rc.json();
  // the game's own this-or-thats plus the ones written for this page: one engine reads them all
  E = createEngine({ ...bank, cards: bank.cards.concat(C.cards) });
  CARDS = new Map([...bank.cards.filter(c => c.type === 'tt'), ...C.cards].map(c => [c.id, c])); PEOPLE = new Map(C.people.map(p => [p.id, p]));
  st = load();
  window.__call = { E, C, get st() { return st; }, get R() { return R; }, dayNo, dailyId, linkFor, enc, dec, begin, KEY };
  const P = readLink();
  if (P && !P.bad) return showIntro(P);
  if (P?.bad) clearHash();
  begin();
  if (P?.bad) { const n = el('p', 'pl-fine ci-badlink', 'That link didn’t open, so here is today’s stranger.'); stage.firstElementChild?.append(n); }
}
addEventListener('hashchange', () => { const P = C && readLink(); if (P && !P.bad) showIntro(P); });
boot().catch(e => { stage.replaceChildren(el('p', 'pl-err', 'The game couldn’t load. Refresh to try again.')); if (window.console) console.warn('call', e && e.message); });
