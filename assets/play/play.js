// neocast.us/play: Start from scratch (Martin, Oct 29 2026). The page draws; assets/play/engine.mjs decides.
// Flow: intro → chapters (heading alone) → cards → readings → the reveal (your own map) → save (create an account,
// or sign in and it joins the map already there) → the Neocast app saves it and opens the map. "Save & start" works
// at any point; after the core it goes on forever (infinite mode), with a small reward for ten answers a day.
// Progress lives in this browser (localStorage) until it's saved; a link from the app (#continue=…) picks it up again.
import { createEngine } from './engine.mjs?v=dd6282a2';
import { drawCard, openSheet, count } from './kit.mjs?v=042d5d4f';

const doc = document.documentElement, motion = doc.classList.contains('motion');
const D = JSON.parse(document.getElementById('play-data').textContent);
const KEY = 'neocast.play.v1', WEEKS4 = 28 * 864e5;
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sleep = ms => new Promise(r => setTimeout(r, motion ? ms : Math.min(ms, 60)));
const stage = $('[data-card]'), panel = $('[data-map-panel]'), fx = $('[data-fx]');
const stageWrap = $('[data-stage]');
let bank, E, S, map = null, mapMod = null, cur = null, busy = false, credits = new Map(), lastLane = null;

// ---------------------------------------------------------------- sound (Martin, Nov 5 2026: sound effects all through
// the game, from Epidemic Sound, and a sound on / mute button top left). Web Audio: each file is fetched once after
// the page has drawn and decoded on the first tap (browsers allow sound only after one). Muted plays nothing at all;
// the choice stays on this device. Missing files are skipped quietly.
const SND = (() => {
  const files = D.sfx || {}, raw = {}, buf = {}, last = {}, heard = [], asked = {};
  const VOL = { start: .6, card: .22, swoosh: .32, tap: .5, tap2: .55, untap: .35, pick: .5, love: .5, nope: .42, meh: .38,
    think: .45, hit: .62, mythic: .6, miss: .5, chapter: .42, reveal: .62, reward: .62, undo: .5, tick: .22, zap: .42, done: .45 };
  let ctx = null, out = null, on = true;
  try { on = localStorage.getItem('nc-sound') !== 'off'; } catch (e) {}
  const load = () => { for (const [k, u] of Object.entries(files)) fetch(u).then(r => r.ok ? r.arrayBuffer() : null).then(a => { if (a) { raw[k] = a; if (ctx) decode(k); } }).catch(() => {}); };
  const decode = k => { const a = raw[k]; if (!a || buf[k]) return; raw[k] = null; ctx.decodeAudioData(a).then(b => { buf[k] = b; }).catch(() => {}); };
  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC || !Object.keys(files).length) return;
    try { ctx = new AC(); out = ctx.createGain(); out.connect(ctx.destination); } catch (e) { ctx = null; return; }
    for (const k of Object.keys(raw)) decode(k);
  }
  addEventListener('pointerdown', unlock, { capture: true, passive: true }); addEventListener('keydown', unlock, { capture: true });
  setTimeout(load, 900);
  function play(k, o = {}) {
    heard.push(k); if (heard.length > 60) heard.shift(); asked[k] = performance.now();
    if (!on || !ctx || !buf[k]) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime; if (last[k] != null && now - last[k] < (o.gap ?? .04)) return; last[k] = now;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf[k];
    if (o.rate) src.playbackRate.value = o.rate;
    g.gain.value = (VOL[k] ?? .5) * (o.vol ?? 1); src.connect(g); g.connect(out); src.start(now + (o.delay || 0));
  }
  function set(v) { on = v; try { localStorage.setItem('nc-sound', v ? 'on' : 'off'); } catch (e) {} if (out) out.gain.value = v ? 1 : 0; paint(); }
  function paint() {
    const b = $('[data-sound]'); if (!b) return;
    b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', on ? 'Sound on. Mute' : 'Muted. Turn sound on'); b.title = on ? 'Mute' : 'Sound on';
    b.classList.toggle('off', !on);
  }
  return { play, set, paint, get on() { return on; }, unlock, heard, since: k => asked[k] == null ? Infinity : performance.now() - asked[k], get ready() { return Object.keys(buf).length; } };
})();
const sfx = (k, o) => SND.play(k, o);

// ---------------------------------------------------------------- images: 3D emoji, app icons, glyph spheres, artwork
function pic(spec, cls = '') {
  if (!spec) return el('span', 'ic ' + cls);
  const [kind, val] = [spec.slice(0, spec.indexOf('/')), spec.slice(spec.indexOf('/') + 1)];
  if (kind === 'e' || kind === 'art') {
    const i = new Image(); i.className = `ic ${kind === 'art' ? 'art' : ''} ${cls}`; i.alt = ''; i.decoding = 'async'; i.draggable = false;
    i.src = D.base + spec + (kind === 'e' ? '.webp' : '');
    return i;
  }
  if (kind === 'app') {
    const a = E.apps.get(val), n = el('span', 'ic app ' + cls); n.setAttribute('role', 'img'); n.setAttribute('aria-label', a ? a.n : '');
    if (a) sprite(n, D.apps600[Math.floor(a.cell / (bank.appGrid.cols ** 2))], a.cell % (bank.appGrid.cols ** 2), bank.appGrid);
    return n;
  }
  if (kind === 'glyph') { const n = el('span', 'ic gly ' + cls); sprite(n, D.glyphs, +val, { cols: 8, cell: 256, gut: 6, size: 2048 }); return n; }
  return el('span', 'ic ' + cls);
}
// a cell of an atlas as a CSS sprite, sized to the element once it has a size
// one cell of an icon sheet, in percentages so it stays exact at any size (and inside a card fit() has scaled down)
function sprite(n, url, c, g) {
  const inner = g.cell - 2 * g.gut, span = g.size - inner;
  n.style.backgroundImage = `url(${url})`;
  n.style.backgroundSize = (g.size / inner * 100).toFixed(4) + '%';
  n.style.backgroundPosition = `${(((c % g.cols) * g.cell + g.gut) / span * 100).toFixed(4)}% ${((Math.floor(c / g.cols) * g.cell + g.gut) / span * 100).toFixed(4)}%`;
}
const TINTS = ['rgba(253,144,19,.16)', 'rgba(253,49,85,.14)', 'rgba(228,9,207,.12)', 'rgba(67,21,255,.10)'];
const tint = s => TINTS[[...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];
const KIND = { music: 'Artist', person: 'Famous face', creator: 'Creator', show: 'Show', movie: 'Movie', franchise: 'Franchise', game: 'Game', book: 'Book', podcast: 'Podcast', food: 'Food', place: 'Place', activity: 'Activity', thing: 'Hot take' };

// ---------------------------------------------------------------- the person's device, quietly (weak evidence only)
function readMeta() {
  const ua = navigator.userAgent || '', now = new Date();
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const device = /iPhone/.test(ua) ? 'an iPhone' : /iPad/.test(ua) || (ios && !/iPhone/.test(ua)) ? 'an iPad' : android ? (/Mobile/.test(ua) ? 'an Android phone' : 'an Android tablet') : /Mac OS X/.test(ua) ? 'a Mac' : /Windows/.test(ua) ? 'a Windows PC' : /CrOS/.test(ua) ? 'a Chromebook' : 'a computer';
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  return { device, os: ios ? 'iOS' : android ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : 'other', tz, hour: now.getHours(), minute: now.getMinutes() };
}

// ---------------------------------------------------------------- saving progress in this browser
let savedCards = 0, savedAtMs = 0;   // how many answers the last Save sent to the account (0 = never from here)
function saveLocal() {
  const d = JSON.stringify({ v: 1, bank: bank.v, seed: S.seed, meta: S.meta, log: E.toLog(S), savedAt: Date.now(), saved: savedCards, savedAtMs });
  try { localStorage.setItem(KEY, d); return true; }
  catch (e) { try { sessionStorage.setItem(KEY, d); } catch (e2) {} return false; }
}
function readLocal() {
  let raw = null; try { raw = localStorage.getItem(KEY) || sessionStorage.getItem(KEY); } catch (e) {}
  try { const d = raw && JSON.parse(raw); if (d && d.v === 1 && Array.isArray(d.log) && Date.now() - d.savedAt < WEEKS4) return d; } catch (e) {}
  return null;
}
function clearLocal() { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch (e) {} }
// ten a day (Martin, Oct 29): a small reward from your Tastebud, then keep going as long as you like. Only answers
// after the core count (infinite mode), never the first run through (Martin, 10:55 PM). Each counted answer is kept
// by id, so Undo takes back exactly what it counted, the reward and the streak included.
const DAY_KEY = 'neocast.play.daily';
const pad2 = n => String(n).padStart(2, '0');
const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const today = () => dayOf(Date.now());
const freshDay = d => ({ day: today(), n: 0, done: false, streak: d?.streak || 0, last: d?.last || '', ids: [] });
let daily = freshDay(null);
try {
  const d = JSON.parse(localStorage.getItem(DAY_KEY) || 'null');
  // a count saved before Oct 29 10:55 PM also counted onboarding answers: today starts again from zero
  if (d && d.day === today()) daily = Array.isArray(d.ids) ? d : { ...freshDay(d), done: !!d.done };
  else if (d) daily = freshDay(d);
} catch (e) {}
function saveDaily() { try { localStorage.setItem(DAY_KEY, JSON.stringify(daily)); } catch (e) {} }
function rollDay() { if (daily.day !== today()) daily = freshDay(daily); }
function countToday(key) {
  rollDay();
  daily.n++; daily.ids.push(key); if (daily.ids.length > 400) daily.ids.splice(0, daily.ids.length - 400);
  if (daily.n >= 10 && !daily.done) {
    daily.was = { streak: daily.streak || 0, last: daily.last || '' };
    daily.streak = daily.last === dayOf(Date.now() - 864e5) ? (daily.streak || 0) + 1 : 1; daily.last = daily.day; daily.done = 'due';
  }
  saveDaily();
}
function uncountToday(key) {
  rollDay();
  const i = daily.ids.lastIndexOf(key); if (i < 0) return;
  daily.ids.splice(i, 1); daily.n = Math.max(0, daily.n - 1);
  if (daily.done && daily.n < 10 && daily.was) { daily.streak = daily.was.streak; daily.last = daily.was.last; daily.done = false; delete daily.was; }
  saveDaily();
}
const dayKey = c => `${S.seed}:${c}`;

// ---------------------------------------------------------------- who's signed in
// neocast.live shares the account's sign-in and answers GET /api/me; neocast.us is a static site with no /api/me.
// Anything but a JSON user counts as signed out.
async function whoAmI() {
  if (/(^|\.)neocast\.us$|\.github\.io$/i.test(location.hostname) || !/^https?:$/.test(location.protocol)) return null;
  const ac = window.AbortController ? new AbortController() : null, t = ac && setTimeout(() => ac.abort(), 4000);
  try {
    const r = await fetch('/api/me', { credentials: 'same-origin', headers: { accept: 'application/json' }, signal: ac?.signal });
    if (!r.ok || !/json/i.test(r.headers.get('content-type') || '')) return null;
    const u = (await r.json())?.user;
    return u && u.id ? u : null;
  } catch (e) { return null; } finally { if (t) clearTimeout(t); }
}
const meP = whoAmI();
let me = null;
const firstName = u => String(u?.name || '').trim().split(/\s+/)[0] || String(u?.email || '').split('@')[0] || '';
// the header: your photo (or your initial in the gradient, like the account's header) and first name, to your account
function showMe(u) {
  const link = $('[data-me]'), signin = $('[data-signin]'); if (!link || !u) return;
  const first = firstName(u), av = $('[data-av]', link);
  const initial = () => { av.classList.remove('photo'); av.replaceChildren(document.createTextNode(([...first][0] || '·').toUpperCase())); };
  const url = typeof u.avatar_url === 'string' && /^(https:\/\/|\/(?!\/))/.test(u.avatar_url) ? u.avatar_url : '';
  if (url) {
    const i = new Image(); i.alt = ''; i.referrerPolicy = 'no-referrer'; i.decoding = 'async';
    i.onerror = initial; i.src = url; av.classList.add('photo'); av.replaceChildren(i);
  } else initial();
  $('[data-me-name]', link).textContent = first;
  link.setAttribute('aria-label', first ? `${first}, your account` : 'Your account');
  link.hidden = false; if (signin) signin.hidden = true;
}
// the save buttons: signed in, it goes straight to your map
const saveText = () => me ? 'Save to your map' : 'Save & start';
// the header button says what a save would add
function saveLabel() {
  const b = $('[data-save]'); if (!b || !S) return;
  const fresh = S.answers - savedCards, lbl = b.querySelector('[data-save-label]'), long = b.querySelector('.lbl-long');
  if (!lbl) return;
  lbl.textContent = savedCards && fresh > 0 ? `Save ${fresh} new` : 'Save';
  if (long) long.textContent = me ? ' to your map' : ' & start';
  b.classList.toggle('due', !!savedCards && fresh > 0);
}
// ---------------------------------------------------------------- compare with a friend (Nov 19)
// The loop the best social quizzes share (Spotify Blend, Co-Star, 16Personalities): the result is an identity worth
// sending, and the link invites the friend to play their own game, not just look. ?with=<code> carries only the
// sharer's type and biggest areas (no answers, apps or names); the friend sees how alike they are at their reveal and
// can send theirs back. It stays on this device while they play.
const PAL_KEY = 'nc-play-with';
let pal = null;
const b64u = s => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
// lift: how far above where people usually are an area sits (the bank's prior), so everyone's Food and Music don't
// make everyone alike
const lift = (k, v) => { const pr = E.areas.find(x => x.k === k)?.prior ?? .5; return Math.max(0, (v - pr) / Math.max(.15, 1 - pr)); };
function palCode(P) {
  const a = [...P.areas].sort((x, y) => lift(y.k, y.score) - lift(x.k, x.score)).slice(0, 8).map(x => [x.k, Math.round(x.score * 100)]);
  const sc = E.status(S).score;   // Dec 9: and how well I read them, so the friend has something to beat
  return b64u(JSON.stringify({ v: 1, t: P.archetype.k, a, g: [sc.me, sc.me + sc.you] }));
}
function readPal() {
  let raw = null;
  try { raw = new URLSearchParams(location.search).get('with'); } catch (e) {}
  const parse = s => {
    try {
      const d = JSON.parse(unb64u(s)), keys = new Set(E.areas.map(x => x.k));
      if (d?.v !== 1 || !Array.isArray(d.a) || !d.a.length || d.a.length > 12) return null;
      const a = d.a.filter(x => Array.isArray(x) && keys.has(x[0]) && Number.isFinite(x[1])).map(([k, s]) => [k, Math.max(0, Math.min(100, s)) / 100]);
      if (!a.length) return null;
      const g = Array.isArray(d.g) && d.g.length === 2 && d.g.every(Number.isFinite) && d.g[1] >= 3 ? [Math.max(0, Math.min(999, d.g[0] | 0)), Math.max(0, Math.min(999, d.g[1] | 0))] : null;
      return { code: s, a, g, t: bank.archetypes.find(x => x.k === d.t) || null };
    } catch (e) { return null; }
  };
  if (raw) { const p = parse(raw); if (p) { try { localStorage.setItem(PAL_KEY, raw); } catch (e) {} return p; } }
  try { const s = localStorage.getItem(PAL_KEY); if (s) return parse(s); } catch (e) {}
  return null;
}
// how alike: the overlap of both people's standout areas (above the usual), weighed by how far each stands out
function palMatch(P) {
  const mine = new Map(P.areas.map(x => [x.k, lift(x.k, x.score)]));
  const myTop = [...mine].sort((x, y) => y[1] - x[1]).slice(0, 8).map(x => x[0]);
  const theirs = new Map(pal.a.map(([k, v]) => [k, lift(k, v)]));
  const floor = .5 * Math.min(...theirs.values()), keys = new Set([...myTop, ...theirs.keys()]);
  let lo = 0, hi = 0;
  for (const k of keys) { const m = mine.get(k) ?? 0, t = theirs.has(k) ? theirs.get(k) : Math.min(m, floor); lo += Math.min(m, t); hi += Math.max(m, t); }
  const name = k => E.areas.find(x => x.k === k)?.name || k;
  const both = pal.a.filter(([k]) => myTop.includes(k)).map(([k]) => name(k));
  const them = pal.a.filter(([k]) => !myTop.includes(k)).map(([k]) => name(k));
  const bothK = pal.a.filter(([k]) => myTop.includes(k)).map(([k]) => k);
  const forTwo = bothK.length ? E.firstPick(S, { areas: bothK, min: .45 }) : null;
  return { pct: Math.round(100 * lo / (hi || 1)), both, them, same: pal.t && pal.t.k === P.archetype.k, forTwo };
}
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
// the card (Dec 9): a picture made on this device with what the link already carries (the type, the biggest areas)
// and the score, the thing people actually send. The link under it is the same compare link as before.
function myCard() {
  const P = E.profile(S), sc = E.status(S).score, n = sc.me + sc.you, top = [...P.areas].sort((a, b) => b.score - a.score).slice(0, 3);
  return drawCard({
    w: 1080, h: 1920, lockup: D.lockup, kicker: 'My life, mapped',
    // the score, whichever way it went: read well, or hard to read
    big: n < 3 ? null : sc.me >= sc.you ? { n: String(sc.me), of: `of ${n}`, label: 'things Neocast guessed about me before I said them.' }
      : { n: String(sc.you), of: `of ${n}`, label: 'guesses about me that Neocast got wrong. I’m hard to read.' },
    title: P.archetype.name, titleGrad: n < 3, titleSizes: n >= 3 ? [88, 76, 64] : [150, 132, 116, 100, 88], titleLines: 2, sub: n >= 3 ? '' : P.archetype.line,
    rows: top.map(a => ({ art: D.base + E.areas.find(x => x.k === a.k).img + '.webp', text: a.name, right: Math.round(a.score * 100) + '%' })), rowH: 132, rowsTitle: 'My biggest areas',
    foot: 'Can it guess you?', url: location.host.replace(/^www\./, '') + '/play',
  });
}
async function sharePal() {
  const url = `${location.origin}${location.pathname}?with=${palCode(E.profile(S))}`;
  sfx('tap2');
  openSheet({ title: pal ? 'Send yours back.' : 'Share your card.', make: myCard, name: 'my-life-map.png', url,
    text: 'I mapped my life on Neocast. Play yours and see how alike we are.',
    note: 'The picture is made on this device. The card and the link carry your type, your biggest areas and the score. Nothing else.' });
}

// a link back from the app: #continue=<{ v, bank, log }>
function readContinue() {
  const h = location.hash; if (!h.startsWith('#continue=')) return null;
  history.replaceState(null, '', location.pathname + location.search);
  try { const d = JSON.parse(decodeURIComponent(h.slice(10))); if (d && d.v === 1 && Array.isArray(d.log) && d.log.length <= 600) return d; } catch (e) {}
  return null;
}

// ---------------------------------------------------------------- the map behind it all
let litTimer = 0;
async function mountMap(withApps = true) {
  const host = $('[data-map]');
  if (!host || !D.mod) return;
  let ok = false, soft = false;
  try {
    const c = document.createElement('canvas'), g = c.getContext('webgl2'); ok = !!g;
    const ext = g && g.getExtension('WEBGL_debug_renderer_info'), rn = ext ? String(g.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(rn);
    const lose = g && g.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
  } catch (e) { ok = false; }
  if (/[?&]still3d\b/.test(location.search)) soft = false;
  if (!ok) { if (!$('.poster', host)) { const i = new Image(); i.className = 'poster'; i.alt = ''; i.src = D.poster; host.append(i); } return; }
  try { mapMod ||= await import(D.mod); } catch (e) { return; }
  const st = S ? E.status(S) : { lit: {}, appsOn: [] };
  const apps = (withApps ? st.appsOn : []).map(k => E.apps.get(k)).filter(Boolean);
  // at most eight per area on the map (the rest are still saved)
  const per = {}; const shown = apps.filter(a => (per[a.area] = (per[a.area] || 0) + 1) <= 8);
  if (map) { try { map.destroy(); } catch (e) {} map = null; }
  const still = !motion || /[?&]still3d\b/.test(location.search);
  map = mapMod.mount(host, {
    cats: D.cats, apps: shown.map(a => ({ k: a.k, cat: a.area, cell: a.cell, color: a.color || '#ffffff' })), atlases: D.apps600, glyphs: D.glyphs, grid: bank.appGrid,
    still, lite: soft, p: mapMod.stepP(2, D.cats.length), open: 1, game: true, lit: st.lit, onFrame: onFrame,
  });
  map.frame = { top: innerWidth < 900 ? 12 : 64, bottom: host.clientHeight - 64 };   // room for the sound button at the top left
  window.__playMap = map;
  mapResting = false; restMap();
}
// on a phone the map band is folded to a progress line while a question is up: nothing to see, so nothing is drawn
let mapResting = false;
function restMap() {
  const rest = innerWidth < 900 && document.body.classList.contains('pl-tight');
  if (map && rest !== mapResting) map.paused = rest;
  mapResting = rest;
}
const labs = new Map();
const labOn = k => +!!labs.get(k)?.classList.contains('on'); // labels already showing keep their place (no flicker)
function onFrame(out) {
  const box = $('[data-labels]'); if (!box) return;
  const st = S ? E.status(S) : null, lit = st ? st.lit : {};
  const maxL = box.clientHeight < 320 ? 4 : box.clientHeight < 520 ? 6 : 9;
  const order = Object.entries(lit).sort((a, b) => b[1] - a[1]).filter(([, v]) => v > .3).slice(0, maxL).map(([k]) => k);
  const show = new Set(order); if (lastLane) show.add(lastLane);
  // nothing touches: the lane in play first, then the most lit; a label that would touch one already
  // placed (or the You label, or the panel edge) tries above its sphere, and otherwise sits this frame out
  const you = $('[data-you]');
  const placed = [], GAP = 4, bw = box.clientWidth, bh = box.clientHeight;
  { const snd = $('[data-sound]'); if (snd && snd.offsetParent) { const r = snd.getBoundingClientRect(), o = box.getBoundingClientRect(); placed.push({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }); } }   // never under the sound button
  if (you && out.you) { const w = you.offsetWidth, h = you.offsetHeight; placed.push({ x: out.you.x - w / 2, y: out.you.y - h / 2, w, h }); }
  const hits = r => r.x < 0 || r.y < 0 || r.x + r.w > bw || r.y + r.h > bh || placed.some(p => r.x < p.x + p.w + GAP && p.x < r.x + r.w + GAP && r.y < p.y + p.h + GAP && p.y < r.y + r.h + GAP);
  const want = D.cats.filter(c => { const q = out.cats[c.k]; return show.has(c.k) && q && q.on > .4 && q.front && !q.behind; })
    .sort((a, b) => (b.k === lastLane) - (a.k === lastLane) || labOn(b.k) - labOn(a.k) || (lit[b.k] || 0) - (lit[a.k] || 0));
  const at = new Map();
  for (const c of want) {
    let n = labs.get(c.k);
    if (!n) { n = el('span', 'pl-lab', c.name); box.append(n); labs.set(c.k, n); }
    const q = out.cats[c.k], w = n.offsetWidth, h = n.offsetHeight;
    const below = { x: q.x - w / 2, y: q.y + q.r + 6, w, h }, above = { x: q.x - w / 2, y: q.y - q.r - 6 - h, w, h };
    const r = !hits(below) ? below : !hits(above) ? above : null;
    if (r) { placed.push(r); at.set(c.k, r); }
  }
  for (const [k, n] of labs) {
    const r = at.get(k);
    n.classList.toggle('on', !!r);
    n.classList.toggle('hot', k === lastLane);
    if (r) n.style.transform = `translate(${r.x.toFixed(1)}px,${r.y.toFixed(1)}px)`;
  }
  if (you && out.you) { you.style.left = out.you.x + 'px'; you.style.top = out.you.y + 'px'; you.classList.add('on'); }
  const th = $('[data-think]'); if (th && out.you) { th.style.left = out.you.x + 'px'; th.style.top = out.you.y + 'px'; }
}
function updateMap(touched) {
  const st = E.status(S);
  if (map) { map.lit = st.lane ? { ...st.lit, [st.lane]: Math.max(st.lit[st.lane] || 0, .8) } : st.lit; for (const k of touched || []) if (k) map.pulse(k); }
  const lane = st.lane;
  if (lane !== lastLane) { lastLane = lane; if (map && lane) map.pulse(lane); }
  meter(st.pct);
  laneChip(lane);
  dots(Math.floor(S.chapter));
  // today's ten shows only in infinite mode (after the core), until it's reached
  const ten = S.coreDone && !daily.done && daily.day === today() && daily.n > 0 && daily.n < 10 ? ` · ${daily.n} of 10 today` : '';
  const c = $('[data-count]'); if (c) c.textContent = S.answers ? `${S.answers} answer${S.answers === 1 ? '' : 's'}${ten}` : '';
  scoreboard(st.score);
  const env = $('[data-env]'); if (env) env.hidden = !st.sealed || st.coreDone;
  saveLabel();
}
// the duel (Nov 26): Neocast against you, every guess and every sealed call, right or wrong. It shows from the first one.
let shownScore = null;
function scoreboard(sc) {
  const box = $('[data-score]'); if (!box || !sc) return;
  const on = sc.me + sc.you > 0; box.hidden = !on; document.body.classList.toggle('pl-scored', on);
  if (!on) { shownScore = null; return; }
  for (const k of ['me', 'you']) {
    const n = $(`[data-score-${k}]`, box); if (!n) continue;
    const was = shownScore?.[k]; n.textContent = sc[k];
    if (motion && was != null && sc[k] > was) { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); }
  }
  shownScore = { ...sc };
}
const buzz = p => { try { navigator.vibrate?.(p); } catch (e) {} };
let shownPct = 0;
function meter(p) {
  const n = $('[data-pct]'), n2 = $('[data-pct2]'), b = $('[data-meterbar]'); if (!n) return;
  b.style.width = p + '%';
  const put = v => { n.textContent = v; if (n2) n2.textContent = v; };
  const from = shownPct, t0 = performance.now(); shownPct = p;
  if (!motion) { put(p); return; }
  (function roll(now) { const k = clamp((now - t0) / 560), e = 1 - Math.pow(1 - k, 3); put(Math.round(from + (p - from) * e)); if (k < 1) requestAnimationFrame(roll); })(t0);
}
function laneChip(area) {
  const chip = $('[data-lane]'); if (!chip) return;
  if (!area) { chip.classList.remove('on'); chip.replaceChildren(); return; }   // empty, it takes no room (it used to push Undo off a phone's screen)
  const a = E.areas.find(x => x.k === area); if (!a) return;
  chip.replaceChildren(pic('glyph/' + a.g, 'gly'), el('span', null, a.name)); chip.classList.add('on');
}
function dots(ch) {
  const box = $('[data-dots]'); if (!box) return;
  if (!box.children.length) for (let i = 1; i <= 5; i++) box.append(el('i'));
  [...box.children].forEach((d, i) => { d.classList.toggle('on', i + 1 === Math.min(5, ch)); d.classList.toggle('done', i + 1 < ch); });
}

// ---------------------------------------------------------------- effects
function rings(x, y) {
  if (!motion) return;
  const cols = ['#FD9013', '#FD3155', '#F0207F', '#E409CF', '#A512E6', '#6A14F8', '#4315FF'];
  cols.forEach((c, i) => { const r = el('i', 'ring'); r.style.left = x + 'px'; r.style.top = y + 'px'; r.style.borderColor = c; r.style.setProperty('--r', (Math.max(innerWidth, innerHeight) * (.5 + i * .16)) + 'px'); r.style.animationDelay = (i * 32) + 'ms'; fx.append(r); setTimeout(() => r.remove(), 1300); });
  const f = el('i', 'flash'); fx.append(f); setTimeout(() => f.remove(), 400);
}
function stamp(text, grey, tier) {
  const s = el('div', 'stamp' + (grey ? ' grey' : '') + (tier ? ' ' + tier : '')); s.append(el('i', 'hole'), el('span', null, text));
  stage.append(s); setTimeout(() => s.remove(), motion ? 950 : 700);
}
function zap(node, ms) {
  if (!motion || !node) return;
  const r = node.getBoundingClientRect(), z = el('span', 'zap', `⚡ ${(ms / 1000).toFixed(1)}s`);
  z.style.left = (r.left + r.width / 2) + 'px'; z.style.top = (r.top - 8) + 'px'; fx.append(z); setTimeout(() => z.remove(), 1200);
}

// ---------------------------------------------------------------- timing: from the moment a card can be answered
function tracker() {
  const t = { t0: performance.now(), hidden: 0, hidAt: 0, h: 0, ch: 0, hov: new Map() };
  t.onVis = () => { if (document.hidden) t.hidAt = performance.now(); else if (t.hidAt) { t.hidden += performance.now() - t.hidAt; t.hidAt = 0; } };
  document.addEventListener('visibilitychange', t.onVis);
  t.ms = () => Math.max(0, Math.round(performance.now() - t.t0 - t.hidden));
  // hovering another option for a beat before choosing reads as a near-miss
  t.watch = (node, value) => {
    node.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') t.hov.set(value, performance.now()); });
    node.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; const s = t.hov.get(value); if (s && performance.now() - s > 250) t.h++; t.hov.delete(value); });
  };
  t.done = () => document.removeEventListener('visibilitychange', t.onVis);
  return t;
}

// ---------------------------------------------------------------- flow
async function swap(build) {
  const u = $('[data-undo]'); if (u) u.hidden = true;
  const old = stage.firstElementChild;
  if (old && motion) { old.classList.add('leave'); await sleep(230); }
  const box = el('div', 'pl-in' + (motion ? ' enter' : ''));
  build(box);
  // pictures land with the card, not after it (a short wait at most)
  const imgs = [...box.querySelectorAll('img')].filter(i => !i.complete);
  if (imgs.length) await Promise.race([Promise.all(imgs.map(i => i.decode().catch(() => {}))), sleep(500)]);
  stage.replaceChildren();
  stage.append(box);
  fit(box);
  stageWrap.scrollTop = 0; stageWrap.classList.remove('scrolled'); moreBelow();
  busy = false;
  return box;
}
// Martin, Nov 5 2026: questions fit the screen ("web def shouldn't need any scrolling"). A card that runs past the
// stage tightens step by step (data-fit 1–3: a smaller heading, denser tiles and options, the keyboard hint and a
// repeated instruction dropped); on a computer, if it still doesn't fit, the whole card scales down until it does.
// Phones and narrow windows have their own rule (fitPhone, below): nothing shrinks there.
// The save-and-review screen is a list that can be long, so it keeps its own scrolling.
function fit(box = stage.firstElementChild) {
  if (!box || !box.isConnected) return;
  box.removeAttribute('data-fit'); box.style.zoom = '';
  if (innerWidth < 900) return fitPhone(box);
  document.body.classList.remove('pl-tight'); restMap();
  if (box.classList.contains('pl-finish')) return;
  // the readings and the reveal are results, not questions: their display lines stay as they are; the whole screen
  // scales down if it must
  const result = box.matches('.pl-reveal,.pl-rd,.pl-reward,.pl-rv');
  const room = () => stageWrap.clientHeight - stage.offsetTop - parseFloat(getComputedStyle(stage).paddingTop) - 26;
  const need = () => box.offsetHeight;
  for (let lv = 1; lv <= 3 && !result && need() > room(); lv++) box.dataset.fit = lv;
  const n = need(), r = room();
  if (n > r) box.style.zoom = String(Math.max(.62, Math.floor(r / n * 995) / 1000));
}
// Phones (Martin, Dec 9 2026: "make it a lot more mobile friendly"). Nothing is scaled down and no type gets smaller.
// - A question folds the map band to a progress line under the header (pl-tight), so every question starts at the
//   same height, with the percentage, the score and Undo in one strip. The band opens for the screens that are about
//   the map (the welcome, a chapter title, a reading, the reveal, the reward, saving), unless that would push the
//   screen's button out of view; a reading that is still too long scrolls. A phone on its side keeps it folded.
// - A screen's main action (Done, Keep going, Try me) sits in a bar at the bottom of the screen, in reach of a thumb
//   (m-bar), and a long grid scrolls under it. The reveal and the save screen are long pages with their own layout.
// - A question with room to spare sits a little below the middle of it (the stylesheet: m-col, pl-qc), so its answers
//   are where a thumb is.
// - Options whose labels would run past two lines get a full row each; a tile whose word is too long for it takes
//   two places (wider than a phone, the whole grid gets wider cells).
// - A screen that is a few rows of pixels too tall gives up some air (m-snug) rather than scroll for so little.
// (measured on the card's frame, which never moves: scrollHeight would count a card that is still sliding in as too tall)
const wrapBox = () => stageWrap.getBoundingClientRect();
const cardEnd = () => stage.getBoundingClientRect().bottom - wrapBox().top + stageWrap.scrollTop;
const overflows = () => cardEnd() > wrapBox().height + .25;
const moreBelow = () => stageWrap.classList.toggle('m-below', stageWrap.scrollTop + wrapBox().height < cardEnd() - 12);
function fitPhone(box) {
  const B = document.body.classList, W = stageWrap.classList, page = box.matches('.pl-reveal,.pl-finish');
  for (const n of box.querySelectorAll(':scope > .m-bar')) n.classList.remove('m-bar');
  const bar = page ? null : [...box.children].filter(n => n.matches('.pl-foot,.pl-actions')).at(-1) || null;
  if (bar) bar.classList.add('m-bar');
  box.classList.toggle('m-col', !page); box.classList.toggle('m-hasbar', !!bar); W.toggle('m-barred', !!bar); W.toggle('m-fade', !bar && !box.classList.contains('pl-reveal'));
  W.toggle('m-intro', box.classList.contains('pl-intro'));
  const opts = box.querySelector('.opts');
  // a short list with a label that would run to three lines gets a full row for each option (a long list keeps two columns)
  if (opts) { opts.classList.remove('m-one'); if (opts.children.length <= 6 && [...opts.querySelectorAll('.op > span:not(.ic)')].some(x => x.offsetHeight > 2.6 * parseFloat(getComputedStyle(x).lineHeight))) opts.classList.add('m-one'); }
  const tiles = box.querySelector('.tiles');
  if (tiles) {
    // a word too long for its tile: on a phone that tile takes two places and the grid stays four across (m-w2);
    // on anything wider the whole grid gets wider cells (m-wide)
    tiles.classList.remove('m-wide'); for (const t of tiles.querySelectorAll('.m-w2')) t.classList.remove('m-w2');
    const t0 = tiles.querySelector('.tl'), cs = t0 && getComputedStyle(t0), inner = t0 ? t0.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) : 0;
    const long = t0 ? [...tiles.querySelectorAll('.tl > span:not(.bd):not(.ic)')].filter(x => x.offsetWidth > inner + .5) : [];
    if (long.length && innerWidth < 600) for (const x of long) x.parentElement.classList.add('m-w2');
    else if (long.length) tiles.classList.add('m-wide');
  }
  const mapScreen = innerHeight >= 480 && box.matches('.pl-intro,.pl-title:not(.pl-round),.pl-rd,.pl-rv,.pl-reveal,.pl-reward,.pl-finish');
  B.toggle('pl-tight', !mapScreen); box.classList.remove('m-noquick', 'm-snug');
  if (!page && overflows()) {
    // the welcome's short links give way before its map does; folded, they come back if there is room for them
    const quick = !!box.querySelector('[data-quick]');
    if (quick) box.classList.add('m-noquick');
    if (mapScreen && overflows()) { B.add('pl-tight'); if (quick) { box.classList.remove('m-noquick'); if (overflows()) box.classList.add('m-noquick'); } }
  }
  // a few rows of pixels too tall: give up some air (the stylesheet's m-snug), if that makes it fit
  if (!page && overflows() && cardEnd() - wrapBox().height <= 72) { box.classList.add('m-snug'); if (overflows()) box.classList.remove('m-snug'); }
  W.toggle('m-scroll', overflows()); moreBelow(); restMap();
}
let fitT = 0;
addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(() => fit(), 140); });
addEventListener('orientationchange', () => { clearTimeout(fitT); fitT = setTimeout(() => fit(), 320); });
// a screen's own buttons (and its timer) move on once, however many times they fire
function advance() { if (busy) return; busy = true; step(); }
// Dec 9: a reading ends on what comes next ("Next · chapter 2 of 5: Your world."), so the chapter it leads into starts
// on its first card, without a title screen of its own (three title screens fewer on the way to the reveal)
let skipTitle = false;
function step() {
  const s = E.next(S);
  saveLocal();
  if (s.kind === 'chapter' && skipTitle && s.n >= 2 && s.n <= 4) { skipTitle = false; updateMap(); return step(); }
  skipTitle = false;
  if (s.kind === 'chapter') return showChapter(s);
  if (s.kind === 'reading') return showReading(s);
  if (s.kind === 'reveal' || s.kind === 'end') return showReveal(s.kind === 'end');
  if (s.kind === 'card') return showCard(s.card);
}
function heading(text, cls) {
  // display line: each word in its own mask, the last word in the gradient
  const h = el('h2', cls); const words = text.split(' ');
  words.forEach((w, i) => {
    const m = el('span', 'w'), wi = el('span', 'wi' + (i === words.length - 1 ? ' gt' : '')); wi.textContent = w; wi.style.setProperty('--i', i);
    m.append(wi); h.append(m); if (i < words.length - 1) h.append(' ');
  });
  return h;
}
async function showChapter(s) {
  cur = null; if (SND.since('start') > 1500) sfx('chapter');   // not on top of the Start chimes
  if (s.n === 2 || s.n === 4 || s.n === 6) mountMap(true);

  const box = await swap(b => {
    b.classList.add('pl-title');
    b.append(el('p', 'n', s.n <= 5 ? `Chapter ${s.n} of 5` : 'Bonus'), heading(s.title, ''), el('p', null, s.sub));
    const act = el('div', 'pl-actions pl-title-go'), go = el('button', 'btn pri', 'Let’s go'); go.type = 'button';
    go.onclick = () => { clearTimeout(t); advance(); }; act.append(go); b.append(act);
  });
  updateMap(); undoButton(true);
  const t = setTimeout(() => { if (box.isConnected) advance(); }, motion ? 2600 : 1200);
  keyOnce(k => { if (k === 'Enter' || k === ' ') { clearTimeout(t); advance(); return true; } });
}
let keyHandler = null;
function keyOnce(fn) { keyHandler = fn; }
addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,[contenteditable]') && e.key !== 'Enter') return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (keyHandler && keyHandler(e.key) === true) { e.preventDefault(); keyHandler = null; }
});

// Undo (Martin, Oct 29: a lock-in so a misclick isn't final; 10:55 PM: as many times as you like): each press takes
// back the latest answer and shows that card again, back through the whole game. The game is rebuilt from the log
// without it (engine.undo), so nothing of it stays, and today's count gives back what it counted.
// It shows on every screen of the game (cards, chapter titles, readings, the reveal, the reward) while there's
// an answer to take back; never on the welcome, start-over or save screens.
function undoButton(on) {
  const u = $('[data-undo]'); if (!u) return;
  u.hidden = !(on && S && E.canUndo(S));
}
async function undo() {
  if (busy || !S) return;
  const u = E.undo(S); if (!u) return;
  busy = true; cur = null; keyHandler = null; sfx('undo');
  const appsBefore = E.status(S).appsOn.join();
  S = u.S;
  savedCards = Math.min(savedCards, S.answers);
  uncountToday(dayKey(u.entry.c));
  saveLocal();
  // an app the undone answer put on the map comes off it
  if (E.status(S).appsOn.join() !== appsBefore) mountMap(true);
  // an answer given on the reveal's pick: the pick is back where it was, with its three answers
  if (pickSlot?.m.isConnected && pickSlot.done.at(-1) === u.entry.c) {
    pickSlot.done.pop();
    const fp = E.firstPick(S, { skip: pickSlot.skip }); if (fp) paintPick(fp); else pickSlot.m.remove();
    busy = false; updateMap(); undoButton(true); fit();
    return;
  }
  // the very card that was answered (a guess keeps its "I'm 86% sure" and its tier); after a reload, rebuilt from its id
  // Nov 5: with the answer it had, so it can be adjusted instead of redone from scratch
  const card = shown.get(u.entry.c) || u.card;
  if (card) await showCard(card, u.entry.v); else { busy = false; step(); }
}
const shown = new Map();
async function showCard(card, prev) {
  shown.set(card.id, card); if (shown.size > 800) shown.delete(shown.keys().next().value);
  const t = tracker();
  const build = { tt: buildTT, react: buildReact, tiles: buildTiles, pick: buildPick, multi: buildMulti, rank: buildRank, slider: buildSlider, duel: buildDuel, guess: buildGuess, trio: buildTrio }[card.type];
  if (card.type === 'guess' || card.type === 'trio') { await thinking(card); }
  else if (card.bolt?.i === 1 && prev === undefined) await roundTitle('Lightning round.', 'Five quick ones. Go with your gut.', 'bolt');
  else if (card.sealed && prev === undefined && !E.status(S).calls.n) await roundTitle('Now watch this.', 'I’ll seal my call before you answer. Then we flip it.', 'arch', 'Next trick');
  else if (prev === undefined) sfx(card.type === 'tt' || card.type === 'duel' || card.vs ? 'swoosh' : 'card');   // Undo has its own sound
  await swap(b => { b.classList.add('pl-qc'); build(b, card, t, prev ?? null); });
  cur = card;
  t.t0 = performance.now() + (motion ? 300 : 0);
  updateMap(); undoButton(true);
}
async function thinking(card) {
  // the first try of a round says what the round is
  if (card?.tries?.i === 1) return roundTitle('Three tries.', 'Can I guess your go-to in three?', 'top');
  if (card?.type === 'trio') return roundTitle('Spot my mistake.', 'Three guesses at once. One might be wrong.', 'trio');
  if (card?.tries) return;
  // Dec 9: inside a streak the next guess comes straight away (the beat before each one added up to half a minute a
  // game); the first guess and the bold ones keep the full beat
  if (card?.streak?.i > 1) { sfx('think', { vol: .6 }); return; }
  panel.classList.add('thinking'); if (map) map.nudge = true; sfx('think');
  await swap(b => { const h = el('div', 'pl-hmm'); h.append(el('span', 'orb'), el('p', null, card?.opening ? 'Okay. I think I know.' : 'Hmm… let me guess.')); b.append(h); });
  await sleep(card?.opening || card?.tier ? 1000 : 650);
  panel.classList.remove('thinking'); if (map) map.nudge = false;
}
// a round's title card: a beat that says a game is starting (Nov 19)
async function roundTitle(title, sub, kind, label = 'Round') {
  sfx(kind === 'bolt' ? 'zap' : 'chapter', { vol: .8 });
  await swap(b => {
    b.classList.add('pl-title', 'pl-round');
    const tag = el('p', 'n'); tag.append(pic(bank.guessArt?.[kind]), el('span', null, label));
    b.append(tag, heading(title, ''), el('p', null, sub));
  });
  await sleep(motion ? 1300 : 900);
}
let boltT = [];
async function submit(card, value, t, node) {
  if (busy || card !== cur) return; busy = true; cur = null;   // one answer per card, never to a card that's leaving
  t.done(); keyHandler = null;
  const ms = t.ms(), at = Math.round(performance.now() - (window.__playT0 || 0));
  const infinite = S.coreDone;   // today's ten counts only after the core
  const res = E.answer(S, card, value, { ms, h: t.h, ch: t.ch, at });
  answerSound(card, value, res);
  if (infinite) countToday(dayKey(card.id));
  saveLocal();
  const touched = [card.area, card.item?.area];
  if (card.type === 'duel' && res.kept) touched.push(res.kept);
  if (card.id.startsWith('guess:app:')) touched.push(E.apps.get(card.id.split(':')[2])?.area);
  if (card.id.startsWith('top:')) touched.push(card.area);
  if (card.bolt) { if (card.bolt.i === 1) boltT = []; boltT[card.bolt.i - 1] = ms; }
  if (res.flag === 'fast' && node) zap(node, ms);
  if (card.type === 'trio') {
    const r = (node || stage).getBoundingClientRect();
    if (value === 'none') { rings(r.left + r.width / 2, r.top + r.height / 2); stamp(res.line, false); }
    else { if (value === 'more') { stage.classList.add('shake'); setTimeout(() => stage.classList.remove('shake'), 420); } stamp(res.line, value === 'more'); }
    updateMap(touched); await sleep(1100);
  } else if (card.bolt && card.bolt.i === card.bolt.n) {
    const tot = boltT.filter(Boolean).reduce((x, y) => x + y, 0);
    stamp(tot ? `${card.bolt.n} in ${(tot / 1000).toFixed(1)} seconds.` : 'Lightning round done.', false);
    updateMap(touched); await sleep(1000);
  } else if (res.call) {
    // the sealed call flips: what I called, on the pill and on the side I picked
    const c = res.call, pill = stage.querySelector('.pl-seal'), tiles = [...stage.querySelectorAll('.tt-o')];
    if (pill) { pill.classList.add('open', c.hit === true ? 'hit' : c.hit === false ? 'miss' : 'void'); pill.querySelector('span').textContent = c.hit == null ? c.line : c.why && innerWidth < 900 ? c.why : c.said + (c.why ? ' ' + c.why : ''); }
    const mine = c.v ? tiles[c.v === 'l' ? 0 : 1] : null; if (mine) { mine.classList.add('called'); mine.append(el('i', 'call-tag', 'My call')); }
    if (c.hit === true) { const r = (mine || node || stage).getBoundingClientRect(); rings(r.left + r.width / 2, r.top + r.height / 2); stamp(c.line, false); buzz([14, 50, 22]); }
    else if (c.hit === false) { stage.classList.add('shake'); setTimeout(() => stage.classList.remove('shake'), 420); stamp(c.line, true); buzz(30); }
    updateMap(touched);
    await sleep(c.hit == null ? 500 : c.why ? 1500 : 1150);
  } else if (card.type === 'guess' && res.line && res.hit == null) {
    stamp(res.line, true); updateMap(touched); await sleep(700);
  } else if (card.type === 'guess' && res.hit != null) {
    const r = (node || stage).getBoundingClientRect();
    if (res.hit) { rings(r.left + r.width / 2, r.top + r.height / 2); if (res.tier === 'mythical' || card.opening) setTimeout(() => rings(r.left + r.width / 2, r.top + r.height / 2), 260); stamp(card.opening ? 'First try.' : res.line, false, res.tier); buzz([14, 50, 22]); }
    else { stage.classList.add('shake'); setTimeout(() => stage.classList.remove('shake'), 420); stamp(card.opening ? 'Close. One for you.' : res.line, true); buzz(30); }
    updateMap(touched);
    await sleep(900);
  } else {
    updateMap(touched);
    await sleep(card.type === 'tiles' || card.type === 'multi' ? 220 : 160);
  }
  if (daily.done === 'due') { daily.done = true; saveDaily(); return showReward(); }
  step();
}
// each kind of answer has its own sound; guesses land with a chime that climbs through a streak, or a boing
function answerSound(card, value, res) {
  if (res.call && res.call.hit != null) { sfx('pick'); sfx(res.call.hit ? 'hit' : 'miss', { delay: .22, rate: res.call.hit ? 1.08 : 1 }); return; }
  if (card.type === 'trio') { sfx(value === 'none' ? 'hit' : value === 'more' ? 'miss' : 'pick'); if (value === 'none') sfx('mythic', { delay: .18 }); return; }
  if (card.type === 'guess') {
    if (res.hit === true) { const i = card.streak?.i || 1; sfx('hit', { rate: 1 + .06 * Math.min(4, i - 1) }); if (res.tier === 'mythical') sfx('mythic', { delay: .18 }); }
    else if (res.hit === false) sfx('miss'); else sfx('meh');
  } else if (card.type === 'react') {
    const v = String(value);
    sfx(v === 'love' ? 'love' : v === 'nope' ? 'nope' : v === 'like' ? 'pick' : v === 'want' || v.startsWith('wish') ? 'tap2' : 'meh');
  } else if (Array.isArray(value)) sfx(value[0] === 'none' || !value.length ? 'meh' : 'done');
  else if (card.type === 'slider') sfx('done');
  else sfx(value === 'both' || value === 'neither' || value === 'skip' ? 'meh' : 'pick');
  if (res.flag === 'fast') sfx('zap', { delay: .09 });
}
async function showReward() {
  cur = null; keyHandler = null; sfx('reward');
  let svg = '';
  try { const L = await import(D.looks); svg = L.budSvg(L.randomLooks(S.seed >>> 0), { size: 220, mood: 'happy', label: 'Your Tastebud' }); } catch (e) { svg = ''; }
  await swap(b => {
    b.classList.add('pl-reward');
    const bud = el('div', 'bud'); if (svg) bud.innerHTML = svg; else bud.append(pic(bank.guessArt?.reward));
    b.append(bud, heading('Good job.', 'pl-q'), el('p', 'lead', daily.streak > 1 ? `Ten answers today. That’s ${daily.streak} days in a row.` : 'Ten answers today. Come back tomorrow for more guesses about you.'));
    const act = el('div', 'pl-actions');
    const go = el('button', 'btn pri xl', 'Keep going'); go.type = 'button'; go.onclick = () => advance();
    const sv = el('button', 'btn', saveText()); sv.type = 'button'; sv.onclick = () => showFinish();
    act.append(go, sv); b.append(act, el('p', 'pl-fine', 'Keep going as long as you like. There’s always another question, and more guesses about you.'));
  });
  updateMap(); undoButton(true);
  if (motion) { const r = stage.getBoundingClientRect(); rings(r.left + r.width / 2, r.top + r.height / 3); }
  keyOnce(k => { if (k === 'Enter') { advance(); return true; } });
}

// ---------------------------------------------------------------- card builders
function head(b, card, eyebrow) {
  // Nov 19: a follow-up says what opened it ("Because you picked Dogs."), a clarifying question says what surprised me
  if (card.why) b.append(whyLine(card.why));
  if (eyebrow) b.append(el('p', 'pl-eyebrow', eyebrow));
  const q = el('h1', 'pl-q', card.q); q.tabIndex = -1;
  if (card.art) { const r = el('div', 'pl-qrow'); r.append(pic(card.art, 'qa'), q); b.append(r); } else b.append(q);
  if (card.sub) b.append(el('p', 'pl-sub', card.sub));
  requestAnimationFrame(() => q.focus({ preventScroll: true }));
}
function whyLine(text) { const p = el('p', 'pl-why'); p.append(el('i', 'dot'), el('span', null, text)); return p; }
// after Undo: the answer given last time stays marked, so keeping it or changing it is one tap
function was(n) { if (!n) return; n.classList.add('was'); n.setAttribute('aria-pressed', 'true'); }
function keys(text) { const p = el('p', 'pl-keys'); p.innerHTML = text; return p; }

function buildTT(b, card, t, prev) {
  if (card.sealed) { const p = el('p', 'pl-seal'); p.append(el('i', 'cardback'), el('span', null, 'My call is sealed.')); b.append(p); b.classList.add('pl-sealedq'); }
  head(b, card);
  const row = el('div', 'tt pl-body'), nodes = [];
  card.opts.forEach((o, i) => {
    const n = el('button', 'tt-o'); n.type = 'button'; n.style.setProperty('--tint', tint(o.label));
    n.append(el('span', 'bg'), pic(o.img), el('b', null, o.label));
    n.onclick = () => { n.classList.add('sel'); submit(card, o.value, t, n); };
    t.watch(n, o.value); tilt(n); row.append(n); nodes.push(n);
    if (prev === o.value) was(n);
  });
  b.append(row);
  const x = el('div', 'tt-x'); card.extra.forEach(o => { const c = el('button', 'chip', o.label); c.type = 'button'; c.onclick = () => submit(card, o.value, t, c); x.append(c); if (prev === o.value) was(c); });
  b.append(x, keys('<kbd>←</kbd> <kbd>→</kbd> to pick, <kbd>B</kbd> both, <kbd>N</kbd> neither'));
  keyOnce(k => {
    if (k === 'ArrowLeft') { nodes[0].click(); return true; } if (k === 'ArrowRight') { nodes[1].click(); return true; }
    if (k === 'b' || k === 'B') { submit(card, 'both', t); return true; } if (k === 'n' || k === 'N') { submit(card, 'neither', t); return true; }
  });
}
function tilt(n) {
  if (!motion || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  n.addEventListener('pointermove', e => { const r = n.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; n.style.transform = `perspective(900px) rotateY(${(x * 9).toFixed(2)}deg) rotateX(${(-y * 9).toFixed(2)}deg)`; });
  n.addEventListener('pointerleave', () => { n.style.transform = ''; });
}
function buildReact(b, card, t, prev) {
  const prevWish = typeof prev === 'string' && prev.startsWith('wish') ? new Set(prev.slice(5).split(',').filter(Boolean)) : null;
  const it = card.item, wrap = el('div', 'it');
  const artCard = el('div', 'it-card' + (it.img.startsWith('e/') ? ' emo' : ''));
  artCard.style.setProperty('--tint', tint(it.n));
  if (it.img.startsWith('art/')) { const bg = new Image(); bg.className = 'bgblur'; bg.alt = ''; bg.src = D.base + it.img; artCard.append(bg); }
  artCard.append(pic(it.img), el('span', 'kind', KIND[it.kind] || 'Hot take'));
  if (it.img.startsWith('art/')) { const c = credits.get(it.id); if (c) artCard.append(el('span', 'cr', `${c.provider || ''}`)); }
  const st = el('span', 'stampx'); artCard.append(st);
  const right = el('div');
  right.append(el('span', 'gs-tag kind-m', KIND[it.kind] || 'Hot take'));   // phones: the kind beside the picture, not on it
  if (card.bolt) {
    wrap.classList.add('bolt');
    const top = el('div', 'bolt-top'); top.append(el('span', 'gs-tag bolt-tag', `Lightning round · ${card.bolt.i} of ${card.bolt.n}`));
    const clock = el('b', 'bolt-clock', '0.0s'); top.append(clock); right.append(top);
    const t0 = performance.now(), tick = () => { if (!clock.isConnected || cur !== card) return; clock.textContent = ((performance.now() - t0) / 1000).toFixed(1) + 's'; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  } else right.append(el('p', 'pl-eyebrow', card.q));
  const name = el('h1', 'it-name', it.n); name.tabIndex = -1; right.append(name);
  const tried = card.opts.filter(o => o.group === 'tried'), fresh = card.opts.filter(o => o.group === 'new');
  const ans = el('div', 'ans'), row = el('div', 'ans-col');
  const byVal = {};
  let k = 1;
  const mk = (o, small) => {
    const p = el('button', 'pill' + (small ? ' sm untried' : '') + (o.value === 'love' ? ' love' : o.value === 'nope' ? ' no' : '') + (o.value === 'wish' ? ' wish' : ''));
    p.type = 'button'; p.append(el('span', null, o.label), el('span', 'k', String(k++)));
    p.onclick = () => { if (o.value === 'wish' && card.blockers) return askBlockers(); p.classList.add('sel'); submit(card, o.value, t, p); };
    t.watch(p, o.value); byVal[o.value] = p;
    if (prev === o.value || (o.value === 'wish' && prevWish)) was(p);
    return p;
  };
  tried.forEach(o => row.append(mk(o)));
  ans.append(row);
  if (fresh.length) {
    // the never-tried answers sit apart, so nobody forgets they're there (Martin, Oct 29)
    const nb = el('div', 'ans-newbox'); nb.append(el('p', 'ans-newh', 'Haven’t tried it?'));
    const nr = el('div', 'ans-new'); fresh.forEach(o => nr.append(mk(o, true))); nb.append(nr); ans.append(nb);
  }
  right.append(ans);
  // "I wish, but I can't right now": what's in the way, then lock it in
  function askBlockers() {
    if (ans.querySelector('.blk')) return;
    const box = el('div', 'blk'), picked = new Set();
    box.append(el('p', 'blk-h', 'What’s in the way?'), el('p', 'blk-s', 'Pick any that fit.'));
    const chips = el('div', 'blk-chips');
    for (const bl of card.blockers) {
      const c = el('button', 'chip blk-c'); c.type = 'button'; c.append(pic(bl.img), el('span', null, bl.label));
      c.onclick = () => { if (picked.has(bl.value)) { picked.delete(bl.value); c.classList.remove('sel'); sfx('untap'); } else { picked.add(bl.value); c.classList.add('sel'); sfx('tap'); } };
      chips.append(c);
      if (prevWish?.has(bl.value)) c.onclick();   // what was in the way last time, still picked
    }
    const lock = el('button', 'btn pri', 'Lock it in'); lock.type = 'button';
    lock.onclick = () => submit(card, picked.size ? `wish:${[...picked].join(',')}` : 'wish', t, lock);
    // on a phone the button goes to the card's foot, which fitPhone keeps at the bottom of the screen
    if (innerWidth < 900) { const foot = el('div', 'pl-foot'); foot.append(lock); box.append(chips); ans.replaceChildren(box); b.querySelector(':scope > .pl-foot')?.remove(); b.append(foot); }
    else { box.append(chips, lock); ans.replaceChildren(box); }
    sfx('tap2'); fit();
    keyOnce(k2 => { if (k2 === 'Enter') { lock.click(); return true; } });
  }
  right.append(keys(card.bolt ? '<kbd>→</kbd> love, <kbd>←</kbd> not for me, <kbd>↓</kbd> never heard' : '<kbd>→</kbd> love, <kbd>←</kbd> not for me, or the number keys'));
  wrap.append(artCard, right); b.append(wrap);
  requestAnimationFrame(() => name.focus({ preventScroll: true }));
  const all = [...tried, ...fresh];
  keyOnce(key => {
    if (key === 'ArrowRight' && byVal.love) { byVal.love.click(); return true; }
    if (key === 'ArrowLeft' && byVal.nope) { byVal.nope.click(); return true; }
    if (key === 'ArrowUp' && byVal.want) { byVal.want.click(); return true; }
    if (key === 'ArrowDown' && card.bolt && byVal.unknown) { byVal.unknown.click(); return true; }
    const i = +key; if (i >= 1 && i <= all.length) { byVal[all[i - 1].value].click(); return true; }
  });
  swipe(artCard, st, dir => {
    const v = dir === 'r' ? 'love' : dir === 'l' ? 'nope' : dir === 'u' ? (byVal.want ? 'want' : null) : (byVal.unknown ? 'unknown' : byVal.pass ? 'pass' : null);
    if (v && byVal[v]) byVal[v].click(); else return false;
  });
}
// swipe the card: right love, left not for me, up want to try, down never heard / pass
function swipe(n, st, done) {
  let x0 = 0, y0 = 0, on = false, id = 0;
  n.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; on = true; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; n.setPointerCapture(id); n.style.transition = 'none'; });
  n.addEventListener('pointermove', e => {
    if (!on || e.pointerId !== id) return; const dx = e.clientX - x0, dy = e.clientY - y0;
    n.style.transform = `translate(${dx}px,${dy * .6}px) rotate(${dx / 18}deg)`;
    const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy < 0 ? 'u' : 'd'), mag = Math.max(Math.abs(dx), Math.abs(dy));
    st.className = 'stampx ' + (d === 'r' ? 'love' : d === 'l' ? 'no' : 'want'); st.textContent = d === 'r' ? 'Love' : d === 'l' ? 'Nope' : d === 'u' ? 'Want to' : 'Never';
    st.style.opacity = clamp((mag - 30) / 60); st.style.transform = `translate(-50%,-50%) rotate(-10deg) scale(${.7 + .3 * clamp((mag - 30) / 60)})`;
  });
  const end = e => {
    if (!on || e.pointerId !== id) return; on = false; n.style.transition = '';
    const dx = e.clientX - x0, dy = e.clientY - y0, mag = Math.max(Math.abs(dx), Math.abs(dy));
    const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy < 0 ? 'u' : 'd');
    if (mag > 90 && done(d) !== false) { n.style.transform = `translate(${dx * 3}px,${dy * 2}px) rotate(${dx / 10}deg)`; return; }
    n.style.transform = ''; st.style.opacity = 0;
  };
  n.addEventListener('pointerup', end); n.addEventListener('pointercancel', end);
}
const BADGE = { like: '✓', love: '♥', nope: '✕', want: '+', use: '✓', used: '↺', yes: '✓', wish: '☆' };
// a tiles answer back into its tiles: '+x' once, '++x' twice, '-x' three times, '~x' four times, '?x' a blocker
function tilesPrev(prev) {
  const st = new Map(), blk = [];
  for (const x of Array.isArray(prev) ? prev : []) {
    if (typeof x !== 'string') continue;
    if (x[0] === '?') { blk.push(x.slice(1)); continue; }
    const m = /^(\+\+|\+|-|~)(.+)$/.exec(x); if (m) st.set(m[2], { '+': 1, '++': 2, '-': 3, '~': 4 }[m[1]]);
  }
  return { st, blk };
}
function buildTiles(b, card, t, prev) {
  head(b, card);
  const states = card.states, nS = states.length, chosen = new Map(), order = [], preset = [], tileN = new Map();
  let restoring = true;   // pre-set and restored picks are drawn silently
  if (nS > 1) {
    const lg = el('div', 'legend');
    states.forEach((s, i) => { const sp = el('span', `s${i + 1}${s.s === 'want' ? ' want' : ''}${s.s === 'wish' ? ' wish' : ''}`); sp.append(el('b', null, BADGE[s.s] || '✓'), el('i', 'lg-w', `${['Once', 'Twice', 'Three times', 'Four times'][i]}: `), el('i', 'lg-x', `${i + 1}× `), document.createTextNode(s.label.toLowerCase())); lg.append(sp); });
    b.append(lg);
  }
  const grid = el('div', 'tiles pl-body');
  const meta = el('span', 'meta', '');
  const blocked = new Set(); let blk = null;
  const wishOn = () => [...chosen.values()].some(v => states[v - 1]?.s === 'wish');
  const count = () => {
    const n = chosen.size; meta.textContent = n ? `${n} picked` : ''; done.textContent = n ? (card.trick ? 'Go on, guess' : 'Done') : 'Skip for now'; done.classList.toggle('pri', n > 0);
    if (n) none.classList.remove('was');
    // any "Someday" tile: ask once what's in the way (optional), then the person locks it all in with Done
    if (card.blockers && wishOn() && !blk) {
      blk = el('div', 'blk tiles-blk'); blk.append(el('p', 'blk-h', 'What’s in the way of your somedays?'), el('p', 'blk-s', 'Optional. Pick any that fit.'));
      const chips = el('div', 'blk-chips');
      for (const bl of card.blockers) { const c = el('button', 'chip blk-c'); c.type = 'button'; c.dataset.v = bl.value; c.append(pic(bl.img), el('span', null, bl.label)); c.onclick = () => { if (blocked.has(bl.value)) { blocked.delete(bl.value); c.classList.remove('sel'); sfx('untap'); } else { blocked.add(bl.value); c.classList.add('sel'); sfx('tap'); } }; chips.append(c); }
      blk.append(chips); foot.before(blk); if (!restoring) fit();
    } else if (blk && !wishOn()) { blk.remove(); blk = null; blocked.clear(); fit(); }
  };
  card.opts.forEach(o => {
    const n = el('button', 'tl'); n.type = 'button';
    const bd = el('span', 'bd');
    n.append(pic(o.img), el('span', null, o.label), bd);
    n.setAttribute('aria-pressed', 'false');
    n.onclick = () => {
      const s = ((chosen.get(o.value) || 0) + 1) % (nS + 1);
      n.classList.remove('st1', 'st2', 'st3', 'st4', 'pop', 'want', 'wish'); void n.offsetWidth;
      if (!restoring) sfx(s === 0 ? 'untap' : s === 2 ? 'tap2' : 'tap', { rate: s === 3 ? .82 : s === 4 ? .7 : 1 });
      if (s) { chosen.set(o.value, s); n.classList.add('st' + s, 'pop'); const ss = states[s - 1].s; if (ss === 'want' || ss === 'wish') n.classList.add(ss); bd.className = `bd s${s}${ss === 'want' || ss === 'wish' ? ' ' + ss : ''}`; bd.textContent = BADGE[ss] || '✓'; if (!order.includes(o.value)) order.push(o.value); }
      else { chosen.delete(o.value); t.ch++; const i = order.indexOf(o.value); if (i >= 0) order.splice(i, 1); }
      n.setAttribute('aria-pressed', s ? 'true' : 'false'); n.setAttribute('aria-label', `${o.label}${s ? ': ' + states[s - 1].label : ''}`);
      count();
    };
    grid.append(n); tileN.set(o.value, n);
    if (card.pre && card.pre[o.value] != null) preset.push([n, card.pre[o.value]]);
  });
  b.append(grid);
  const foot = el('div', 'pl-foot');
  const none = el('button', 'chip', card.none || 'None of these'); none.type = 'button';
  none.onclick = () => submit(card, ['none'], t, none);
  const done = el('button', 'btn', 'Skip for now'); done.type = 'button';
  done.onclick = () => submit(card, [...order.map(v => ['', '+', '++', '-', '~'][chosen.get(v)] + v), ...[...blocked].map(x => '?' + x)], t, done);
  foot.append(none, meta, done); b.append(foot);
  b.append(keys('Tap a tile again to change it. <kbd>Enter</kbd> when you’re done.'));
  if (prev != null) {
    // after Undo: every tile as it was (in the order it was picked), and what was in the way
    const P = tilesPrev(prev);
    for (const [v, st] of P.st) { const n = tileN.get(v); if (n && st <= nS) for (let i = 0; i < st; i++) n.onclick(); }
    if (blk) for (const c of blk.querySelectorAll('.blk-c')) if (P.blk.includes(c.dataset.v)) c.click();
    if (Array.isArray(prev) && prev[0] === 'none') was(none);
  } else {
    // what a single question already said shows up pre-set (and still counts as this grid's answer)
    for (const [n, idx] of preset) for (let i = 0; i <= idx; i++) n.onclick();
  }
  t.ch = 0; restoring = false;
  count();
  keyOnce(k => { if (k === 'Enter') { done.click(); return true; } });
}
function optButton(o, cls = 'op') {
  const n = el('button', cls); n.type = 'button';
  if (o.img) n.append(pic(o.img)); n.append(el('span', null, o.label), el('i', 'n'));
  return n;
}
function buildPick(b, card, t, prev) {
  head(b, card);
  const box = el('div', 'opts pl-body' + (card.opts.length <= 4 ? ' few' : ''));
  const nodes = card.opts.map((o, i) => { const n = optButton(o); n.onclick = () => { n.classList.add('sel'); submit(card, o.value, t, n); }; t.watch(n, o.value); box.append(n); if (prev === o.value) was(n); return n; });
  b.append(box, keys('Number keys work too.'));
  keyOnce(k => { const i = +k; if (i >= 1 && i <= nodes.length) { nodes[i - 1].click(); return true; } });
}
function buildMulti(b, card, t, prev) {
  head(b, card);
  let restoring = false;
  const sel = [], box = el('div', 'opts pl-body');
  const meta = el('span', 'meta'), done = el('button', 'btn pri', 'Done'); done.type = 'button';
  const refresh = () => { meta.textContent = !sel.length ? (card.max && card.max < card.opts.length ? `Pick up to ${card.max}` : '') : card.max && card.max < card.opts.length ? `${sel.length} of ${card.max}` : `${sel.length} picked`; done.disabled = sel.length < (card.min || 0); };
  card.opts.forEach(o => {
    const n = optButton(o);
    n.onclick = () => {
      const i = sel.indexOf(o.value);
      if (i >= 0) { sel.splice(i, 1); n.classList.remove('sel'); t.ch++; if (!restoring) sfx('untap'); }
      else {
        if (!restoring) sfx('tap', { rate: 1 + .04 * Math.min(6, sel.length) });
        if (card.max && sel.length >= card.max) { const old = sel.shift(); box.querySelector(`[data-v="${CSS.escape(old)}"]`)?.classList.remove('sel'); }
        // "none" style options clear the rest
        if (/^(none|nothing|no)$/.test(o.value)) { sel.splice(0); box.querySelectorAll('.op.sel').forEach(x => x.classList.remove('sel')); }
        else { const ni = sel.findIndex(v => /^(none|nothing|no)$/.test(v)); if (ni >= 0) { box.querySelector(`[data-v="${CSS.escape(sel[ni])}"]`)?.classList.remove('sel'); sel.splice(ni, 1); } }
        sel.push(o.value); n.classList.add('sel');
      }
      refresh();
    };
    n.dataset.v = o.value; box.append(n);
  });
  done.onclick = () => submit(card, sel.slice(), t, done);
  const foot = el('div', 'pl-foot'); foot.append(meta, done);
  // after Undo: the options picked last time, still picked
  if (Array.isArray(prev)) { restoring = true; for (const v of prev) box.querySelector(`[data-v="${CSS.escape(String(v))}"]`)?.onclick(); restoring = false; t.ch = 0; }
  b.append(box, foot); refresh();
  keyOnce(k => { if (k === 'Enter' && !done.disabled) { done.click(); return true; } });
}
function buildRank(b, card, t, prev) {
  head(b, card);
  const sel = [], box = el('div', 'opts pl-body');
  const nodes = new Map();
  const paint = () => { for (const [v, n] of nodes) { const i = sel.indexOf(v); n.classList.toggle('sel', i >= 0); n.querySelector('.n').textContent = i >= 0 ? String(i + 1) : ''; } };
  card.opts.forEach(o => {
    const n = optButton(o); nodes.set(o.value, n);
    n.onclick = () => {
      const i = sel.indexOf(o.value); if (i >= 0) { sel.splice(i, 1); t.ch++; sfx('untap'); } else if (sel.length < (card.max || 3)) { sel.push(o.value); sfx('tap', { rate: [1, 1.12, 1.26][sel.length - 1] || 1.26 }); }
      paint(); if (sel.length === (card.max || 3)) setTimeout(() => { if (sel.length === (card.max || 3)) submit(card, sel.slice(), t, n); }, 450);
    };
    box.append(n);
  });
  // after Undo: the ranking as it was; tapping one takes it out, and the third pick locks it in again
  if (Array.isArray(prev)) { for (const v of prev) if (nodes.has(v) && !sel.includes(v) && sel.length < (card.max || 3)) sel.push(v); paint(); }
  b.append(box);
}
function buildSlider(b, card, t, prev) {
  head(b, card);
  const box = el('div', 'sl pl-body'), v = el('span', 'sl-v'), inp = document.createElement('input');
  inp.type = 'range'; inp.min = card.min; inp.max = card.max; inp.step = card.step || 1; inp.value = Math.round((card.min + card.max) / 2 / (card.step || 1)) * (card.step || 1);
  inp.setAttribute('aria-label', card.q);
  const mark = card.marks ? new Image() : null; if (mark) { mark.className = 'sl-mark'; mark.alt = ''; }
  let moved = false;
  if (typeof prev === 'number' && prev >= card.min && prev <= card.max) { inp.value = prev; moved = true; }   // after Undo: where it was
  const fmt = x => card.money ? (x >= card.max ? `$${x}+` : `$${x}`) : x >= card.max && card.right?.endsWith('+') ? `${x}+` : String(x);
  const draw = () => {
    const x = +inp.value, p = (x - card.min) / (card.max - card.min);
    v.textContent = fmt(x); inp.style.setProperty('--p', (p * 100).toFixed(1) + '%');
    if (mark) { const i = Math.round(p * (card.marks.length - 1)); mark.src = D.base + card.marks[i] + '.webp'; }
  };
  inp.oninput = () => { moved = true; draw(); sfx('tick', { gap: .05, rate: .85 + .5 * (+inp.value - card.min) / ((card.max - card.min) || 1) }); };
  const top = el('div'); top.append(v); if (mark) top.append(mark);
  const ends = el('div', 'sl-ends'); ends.append(el('span', null, card.left || ''), el('span', null, card.right || ''));
  box.append(top, inp, ends); b.append(box);
  const foot = el('div', 'pl-foot'), go = el('button', 'btn pri', 'Lock it in'); go.type = 'button';
  go.onclick = () => submit(card, +inp.value, t, go);
  foot.append(go); b.append(foot); draw();
  keyOnce(k => { if (k === 'Enter') { go.click(); return true; } });
}
function buildDuel(b, card, t, prev) {
  head(b, card);
  const row = el('div', 'duel pl-body');
  const nodes = card.opts.map(o => { const n = el('button', 'tt-o'); n.type = 'button'; n.style.setProperty('--tint', tint(o.value)); n.append(el('span', 'bg'), pic(o.img), el('b', null, o.label)); n.onclick = () => { n.classList.add('sel'); submit(card, o.value, t, n); }; t.watch(n, o.value); tilt(n); if (prev === o.value) was(n); return n; });
  row.append(nodes[0], el('span', 'vs', 'vs'), nodes[1]); b.append(row);
  const x = el('div', 'tt-x'); card.extra.forEach(o => { const c = el('button', 'chip', o.label); c.type = 'button'; c.onclick = () => submit(card, o.value, t, c); x.append(c); if (prev === o.value) was(c); });
  b.append(x);
  keyOnce(k => { if (k === 'ArrowLeft') { nodes[0].click(); return true; } if (k === 'ArrowRight') { nodes[1].click(); return true; } });
}
function buildGuess(b, card, t, prev) {
  const g = el('div', 'gs');
  const art = el('div', 'gs-art');
  if (card.img && card.img.startsWith('art/')) { const bg = new Image(); bg.className = 'bgblur'; bg.alt = ''; bg.src = D.base + card.img; art.append(bg); }
  if (card.img) art.append(pic(card.img)); else { const o = el('span', 'orb'); o.style.cssText = 'width:58%;height:58%;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffd1f1 0%,#ff6fd0 28%,#e21fc0 58%,#7a16d0 100%);box-shadow:0 18px 40px -14px rgba(228,9,207,.65)'; art.append(o); }
  const right = el('div');
  const tagRow = el('div', 'gs-tags');
  tagRow.append(el('span', 'gs-tag' + (card.tier ? ' ' + card.tier : ''), card.tag || 'My guess'));
  // the last guesses are counted out ("2 of 3": the engine knows how many are left); a streak mid-game says only how
  // far it has come (Dec 9: "1 of 3" promised two more that didn't always come)
  if (card.streak && card.streak.n > 1 && Math.floor(card.chapter) === 5) tagRow.append(el('span', 'gs-streak', `Last guesses · ${card.streak.i} of ${card.streak.n}`));
  else if (card.streak && card.streak.i > 1) tagRow.append(el('span', 'gs-streak', `Guess streak · ${card.streak.i}`));
  if (card.tries) tagRow.append(el('span', 'gs-streak', `Try ${card.tries.i} of ${card.tries.n}`));
  right.append(tagRow);
  if (card.tier) g.classList.add(card.tier);
  const q = el('h1', 'pl-q', card.q); q.tabIndex = -1; right.append(q);
  const sure = el('div', 'gs-sure'), bar = el('span', 'bar'), fill = el('i'), pctN = el('b', null, card.sub || '');
  bar.append(fill); sure.append(bar, pctN); right.append(sure);
  setTimeout(() => { fill.style.width = Math.round(clamp(card.p || .7, .5, .97) * 100) + '%'; }, 120);
  // Dec 9: the answers behind the guess, in their own words (the engine reads them back from the log)
  if (card.because?.length) { g.classList.add('has-from'); right.append(fromChips(card.because, 'From your answers')); }
  const ans = el('div', 'ans'), row = el('div', 'ans-row'); row.style.setProperty('--n', Math.min(4, card.opts.length));
  const nodes = card.opts.map((o, i) => { const p = el('button', 'pill' + (i === 0 ? ' love' : '')); p.type = 'button'; p.append(el('span', null, o.label), el('span', 'k', String(i + 1))); p.onclick = () => submit(card, o.value, t, art); t.watch(p, o.value); row.append(p); if (prev === o.value) was(p); return p; });
  ans.append(row); right.append(ans);
  g.append(art, right); b.append(g);
  requestAnimationFrame(() => q.focus({ preventScroll: true }));
  keyOnce(k => { const i = +k; if (i >= 1 && i <= nodes.length) { nodes[i - 1].click(); return true; } });
}
// receipts: a quiet label and the answers as chips
function fromChips(labels, lead) {
  const f = el('p', 'pl-from'); f.dataset.from = '';
  if (lead) f.append(el('span', 'k', lead));
  labels.forEach((l, i) => { const c = el('i', null, l); c.style.setProperty('--c', i); f.append(c); });
  return f;
}
function buildTrio(b, card, t, prev) {
  const tagRow = el('div', 'gs-tags'); tagRow.append(el('span', 'gs-tag', card.tag || 'Spot my mistake')); b.append(tagRow);
  const q = el('h1', 'pl-q', card.q); q.tabIndex = -1; b.append(q);
  b.append(el('p', 'pl-sub', 'Tap the one that’s wrong.'));
  const box = el('div', 'opts trio pl-body');
  const nodes = card.opts.map((o, i) => {
    const n = el('button', 'op trio-o'); n.type = 'button';
    if (o.img) n.append(pic(o.img)); n.append(el('span', null, o.label), el('i', 'n', String(i + 1)));
    n.onclick = () => { n.classList.add('sel', 'wrong'); submit(card, o.value, t, n); }; t.watch(n, o.value); box.append(n); if (prev === o.value) was(n); return n;
  });
  b.append(box);
  const x = el('div', 'tt-x'); card.extra.forEach(o => { const c = el('button', 'chip' + (o.value === 'none' ? ' pri' : ''), o.label); c.type = 'button'; c.onclick = () => submit(card, o.value, t, c); x.append(c); if (prev === o.value) was(c); });
  b.append(x, keys('Number keys work too.'));
  requestAnimationFrame(() => q.focus({ preventScroll: true }));
  keyOnce(k => { const i = +k; if (i >= 1 && i <= nodes.length) { nodes[i - 1].click(); return true; } });
}

// ---------------------------------------------------------------- readings, the reveal, the review
async function showReading(r) {
  cur = null; sfx('chapter', { vol: .8 });
  mountMap(true);
  // Dec 9: a line comes with the answers behind it when it has two or more of its own ("You’re a planner." · Plan
  // it · Save it), and the reading ends on what comes next. (A reading with lines only, from an older copy of the
  // engine, draws as it used to.)
  const rows = r.rows?.length ? r.rows : (r.lines || []).map(text => ({ text }));
  if (!rows.length) rows.push({ text: 'Early days. A few more answers and I’ll have plenty to say.' });
  const receipts = rows.some(x => x.from?.length);
  const onward = () => { skipTitle = !!r.next; advance(); };
  const box = await swap(b => {
    b.classList.add('pl-rd');
    b.append(el('p', 'pl-eyebrow g', `So far · ${r.pct}% of you`));
    b.append(heading(['', 'That was quick.', 'Your world, mapped.', 'Now I really see you.', 'Last stretch.', '', 'Here’s what’s new.'][r.n] || 'So far.', 'pl-q'));
    const pnl = el('div', 'glass panel');
    const ul = el('ul', 'lines');
    rows.forEach((row, i) => {
      const li = el('li'); li.append(...wordsOf(row.text, i * 5));
      if (row.from?.length) { const f = fromChips(row.from); f.style.setProperty('--d', i * 5 + row.text.split(' ').length); li.append(f); }   // the chips land as their line finishes
      ul.append(li);
    });
    pnl.append(ul);
    if (r.tells?.length) { const tl = el('div', 'tells'); r.tells.forEach(x => tl.append(el('p', null, x))); pnl.append(tl); }
    // the stamps name who and what in the readings of the bonus rounds (and for an older copy of the engine, whose
    // readings have no rows). The three readings on the way to the reveal say it in their lines: the area stamps
    // there were Food, Music and Social for nearly everyone.
    if (!receipts && (!r.rows?.length || r.n > 3)) {
      const st = el('div', 'stamps');
      const tr = E.profile(S).traits.filter(x => Math.abs(x.v) > .35).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 3);
      tr.forEach(x => st.append(el('span', null, x.label)));
      r.top.slice(0, 3).forEach(a => st.append(el('span', 'w2', a.name)));
      pnl.append(st);
    }
    b.append(pnl);
    const sc = E.status(S).score;
    if (sc.me + sc.you) b.append(el('p', 'pl-fine', `Neocast ${sc.me}, you ${sc.you}. ${sc.you > sc.me ? 'You’re hard to read. I like that.' : sc.me >= 2 * Math.max(1, sc.you) ? 'I’m reading you well.' : 'It’s close.'}`));
    if (r.n === 1) { const ev = el('p', 'pl-sealed'); ev.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2.6"/><path d="m3.8 7.2 8.2 6 8.2-6"/></svg>'; ev.append(el('span', null, 'I just sealed my first impression of you. We’ll open it at the end.')); b.append(ev); }
    // from a friend's link (Dec 9): the match shows as soon as the big picture is in, not only at the very end
    if (pal && r.n >= 2) { const pl = el('p', 'pal-line'); pl.dataset.palLine = ''; pl.append(el('b', null, palMatch(E.profile(S)).pct + '%'), el('span', null, 'alike with your friend so far. It sharpens as you go.')); b.append(pl); }
    else if (pal && r.n === 1) b.append(el('p', 'pl-fine', 'One more chapter and I can tell you how alike you and your friend are.'));
    // what comes next: the chapter starts on its first card, so this is where it is named
    if (r.next) { const nx = el('p', 'rd-next'); nx.dataset.next = ''; nx.append(el('b', null, `Next · chapter ${r.next.n} of 5`), el('span', null, `${r.next.title} ${r.next.sub}`)); b.append(nx); }
    const act = el('div', 'pl-actions');
    const go = el('button', 'btn pri', 'Keep going'); go.type = 'button'; go.onclick = onward;
    const sv = el('button', 'btn', saveText()); sv.type = 'button'; sv.onclick = () => showFinish();
    act.append(go, sv);
    if (pal && r.n >= 2) { const sb = el('button', 'btn plain', 'Send yours back'); sb.type = 'button'; sb.dataset.share = ''; sb.onclick = () => sharePal(); act.append(sb); }
    b.append(act);
  });
  updateMap(); undoButton(true);
  keyOnce(k => { if (k === 'Enter') { onward(); return true; } });
}
function wordsOf(text, offset = 0) {
  return text.split(' ').flatMap((w, i, a) => { const m = el('span', 'w'), wi = el('span', 'wi', w); wi.style.setProperty('--i', i + offset); m.append(wi); return i < a.length - 1 ? [m, document.createTextNode(' ')] : [m]; });
}
let revealCounted = false;
// Dec 9: the reveal opens as two short beats before the map (one tap each): what I called before they told me, then
// what gave them away, each trait with the answers that showed it. A game with too little to show skips a beat.
async function beat(build) {
  let go = null;
  await swap(b => { b.classList.add('pl-rv'); go = build(b); });
  updateMap(); undoButton(true);
  await new Promise(res => {
    const next = () => { if (busy) return; busy = true; keyHandler = null; sfx('tap2'); res(); };
    go.onclick = next;
    keyOnce(k => { if (k === 'Enter' || k === ' ' || k === 'ArrowRight') { next(); return true; } });
  });
}
async function revealStory() {
  const st = E.story(S), sc = st.score, n = sc.me + sc.you;
  const gave = st.gave.length >= 2 || (st.gave.length === 1 && st.gave[0].from.length >= 2);   // one trait from one tap isn't a beat
  const nextBtn = (b, label) => { const act = el('div', 'pl-actions'), go = el('button', 'btn pri xl', label); go.type = 'button'; go.dataset.beatNext = ''; act.append(go); b.append(act); return go; };
  if (n >= 4 && st.hits.length >= 2) await beat(b => {
    b.dataset.beat = 'score';
    const won = sc.me >= sc.you;
    b.append(el('p', 'pl-eyebrow g', 'The reading'), heading(won ? `I called ${sc.me} of ${n}.` : `You beat me, ${sc.you} to ${sc.me}.`, 'pl-q'),
      el('p', 'pl-sub', won ? 'Before you told me. Every guess and every sealed call, counted.' : 'Hard to read. I like that. Here’s what I did get right.'));
    const pnl = el('div', 'glass panel rv-hits');
    st.hits.forEach((h, i) => { const row = el('div', 'rv-hit'); row.style.setProperty('--i', i); row.append(pic(h.img), el('b', null, h.text), el('i', 'ok', '✓')); pnl.append(row); });
    b.append(pnl);
    if (st.calls.n >= 3) b.append(el('p', 'pl-fine', `Sealed calls: ${st.calls.h} of ${st.calls.n} right.`));
    return nextBtn(b, gave ? 'Next' : 'Show me my map');
  });
  if (gave) await beat(b => {
    b.dataset.beat = 'gave';
    b.append(el('p', 'pl-eyebrow g', 'The reading'), heading('What gave you away.', 'pl-q'));
    const pnl = el('div', 'glass panel rv-gave');
    st.gave.forEach((g, i) => { const row = el('div', 'rv-g'), tx = el('div'); row.style.setProperty('--i', i); tx.append(el('b', null, g.label), fromChips(g.from)); row.append(pic(g.img), tx); pnl.append(row); });
    b.append(pnl);
    return nextBtn(b, 'Show me my map');
  });
}
async function showReveal(ended, o = {}) {
  cur = null; sfx('reveal');
  if (!revealCounted && S.coreDone) { revealCounted = true; count('game_finish', { answers: S.answers, friend: pal ? 1 : 0 }); }
  mountMap(true);
  lastLane = null;
  if (!ended && o.story !== false && typeof E.story === 'function') { const before = S; await revealStory(); if (S !== before) return; sfx('chapter', { vol: .7 }); }
  const P = E.profile(S);
  const top = [...P.areas].sort((a, b) => b.score - a.score).slice(0, 5);
  await swap(b => {
    b.classList.add('pl-reveal');
    b.append(el('p', 'pl-eyebrow g', `${E.status(S).pct}% of you, figured out`));
    b.append(heading('This is you.', 'pl-q'));
    b.append(el('p', 'pl-sub', `${P.archetype.name}. ${P.archetype.line}`));
    const grid = el('div', 'grid2'); grid.style.marginTop = '28px';
    const rw = el('div', 'glass rw');
    const topRow = el('div', 'rw-top'), logo = new Image(); logo.src = D.lockup; logo.alt = 'Neocast';
    topRow.append(logo, el('span', 'priv', 'Private'));
    const bars = el('div', 'rw-bars'); for (let i = 0; i < 6; i++) bars.append(el('i', i < 4 ? 'on' : ''));
    rw.append(topRow, bars, el('h3', null, 'Your biggest areas'));
    top.forEach((a, i) => {
      const row = el('div', 'rw-row'), area = E.areas.find(x => x.k === a.k);
      const bits = [...P.apps.use.filter(x => x.area === a.k).map(x => x.n), ...P.items.filter(x => x.area === a.k && x.s === 'love').map(x => x.n)].slice(0, 3);
      const tx = el('div'); tx.append(el('b', null, a.name), el('small', null, bits.join(' · ') || 'Part of your life'));
      row.append(el('span', 'rk', String(i + 1)), pic('glyph/' + area.g), tx, el('span', 'pc', Math.round(a.score * 100) + '%'));
      rw.append(row);
    });
    const side = el('div', 'side'); let forTwoId = null;
    const st = el('div', 'stamps'); st.style.margin = '0';
    st.append(el('span', null, P.archetype.name.replace(/^The /, '')));
    P.traits.filter(x => Math.abs(x.v) > .4).slice(0, 2).forEach(x => st.append(el('span', 'w2', x.label)));
    side.append(st);
    // a friend's link: how alike you are comes first
    if (pal) {
      const M = palMatch(P), m = el('div', 'glass mini pal-m'); m.dataset.pal = '';
      const big = el('div', 'pal-n'); big.append(el('b', 'g', M.pct + '%'), el('span', null, 'alike'));
      m.append(el('h4', null, 'You and your friend'), big);
      const lines = el('ul', 'pal-l');
      if (M.same) lines.append(el('li', null, `You’re both ${pal.t.name}.`));
      if (M.both.length) lines.append(el('li', null, `You both stand out on ${list(M.both.slice(0, 3))}.`));
      if (M.them.length) lines.append(el('li', null, `They’re more into ${list(M.them.slice(0, 2))} than you.`));
      if (!M.both.length && !M.same) lines.append(el('li', null, 'Different lives. Plenty to show each other.'));
      m.append(lines);
      if (M.forTwo) { const ft = el('p', 'pal-for'), tx = el('span'); ft.dataset.forTwo = ''; tx.append('For you two: ', el('b', null, M.forTwo.n), `. You both stand out on ${M.forTwo.areaName}.`); ft.append(pic(M.forTwo.img), tx); m.append(ft); forTwoId = M.forTwo.id; }
      side.append(m);
    }
    // a first pick (Dec 9): one thing they haven't told me about that the map says is theirs, and why
    // (never the thing the friend card already shows for the two of them)
    const skip = forTwoId ? [forTwoId] : null, fp = E.firstPick(S, { skip });
    pickSlot = null;
    if (fp) { const m = el('div', 'glass mini pick-m'); m.dataset.pick = ''; side.append(m); pickSlot = { m, done: [], skip }; paintPick(fp); }
    // the envelope (Nov 26): my first impression, sealed when the first chapter ended; they open it themselves
    const imp = E.impression(S);
    if (imp) {
      const m = el('div', 'glass mini env-m'); m.dataset.envelope = '';
      const shut = el('div', 'env-shut'); shut.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2.6"/><path d="m3.8 7.2 8.2 6 8.2-6"/></svg>';
      const tx = el('div'); tx.append(el('h4', null, 'The envelope'), el('p', null, `My first impression of you, sealed after ${imp.answers} answers.`));
      const open = el('button', 'btn sm pri', 'Open it'); open.type = 'button';
      shut.append(tx, open); m.append(shut);
      open.onclick = () => {
        const held = imp.k === P.archetype.k; sfx(held ? 'hit' : 'reveal', { vol: .8 });
        const inside = el('div', 'env-open');
        inside.append(el('small', null, `After ${imp.answers} answers, I took you for`), el('b', null, imp.name), el('p', null, held ? 'And it held, all the way to the end.' : `Then you showed me more. You turned out to be ${P.archetype.name}.`));
        m.replaceChildren(el('h4', null, 'The envelope'), inside); m.classList.add('opened');
        if (held) { const r = m.getBoundingClientRect(); rings(r.left + r.width / 2, r.top + r.height / 2); }
        fit();
      };
      side.append(m);
    }
    const cards = (pal ? 1 : 0) + (imp ? 1 : 0) + (fp ? 1 : 0), few = cards > 0;
    if (cards >= 3) side.classList.add('tight');
    // beside the ranking there is room for three cards: the friend, the pick and the envelope come first
    if (P.apps.use.length && cards < 3) { const m = el('div', 'glass mini'); m.append(el('h4', null, `${P.apps.use.length} apps on your map`)); const r = el('div', 'appsrow'); P.apps.use.slice(0, cards >= 2 ? 8 : few ? 12 : 18).forEach(a => r.append(pic('app/' + a.k))); m.append(r); side.append(m); }
    if (P.estimates.length && cards < 2) {
      const m = el('div', 'glass mini'); m.append(el('h4', null, 'My best guesses'));
      const dl = el('dl'); P.estimates.slice(0, few ? 3 : 6).forEach(e => { const dd = el('dd', null, e.value + ' '); dd.append(el('small', null, e.confirmed ? '' : '· estimate')); dl.append(el('dt', null, e.label), dd); });
      m.append(dl); side.append(m);
    }
    grid.append(rw, side); b.append(grid);
    // Dec 9: on a phone the reveal is a long page and Save sat at its very end; the two actions now stay in reach at
    // the bottom of the screen while it scrolls (a short label for the second), and Keep going follows the page
    const act = el('div', 'pl-actions rv-act'); act.dataset.revealActions = '';
    const sv = el('button', 'btn pri xl', 'Save my map'); sv.type = 'button'; sv.onclick = () => showFinish();
    act.append(sv);
    const fine = el('p', 'pl-fine', ended ? 'You answered everything I had. Save it and the app takes it from here.' : 'Every answer sharpens your map. You can keep going now or later.');
    // compare with a friend: the link shares your type and biggest areas, nothing else
    const sh = el('button', 'btn share'); sh.type = 'button'; sh.dataset.share = ''; sh.dataset.label = pal ? 'Send yours back' : 'Compare with a friend';
    sh.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="12" r="4.2"/><circle cx="16" cy="12" r="4.2"/></svg><span class="l"></span><span class="s"></span>';   // one of the two labels shows (the short one on a phone), and that one names the button
    sh.querySelector('.l').textContent = sh.dataset.label; sh.querySelector('.l').dataset.lbl = ''; sh.querySelector('.s').textContent = pal ? 'Send back' : 'Compare'; sh.onclick = () => sharePal();
    act.append(sh);
    let more2 = null;
    if (!ended) {
      const more = el('button', 'btn plain rv-more', 'Keep going'); more.type = 'button'; more.onclick = () => advance(); act.append(more);
      more2 = el('p', 'rv-more-m'); const m2 = el('button', 'btn plain', 'Keep going'); m2.type = 'button'; m2.onclick = () => advance(); more2.append(m2);
    }
    b.append(act, fine, el('p', 'pl-fine pal-note', 'Comparing shares your type, your biggest areas and the score. Nothing else leaves this device.'));
    if (more2) b.append(more2);
    b.append(creditsLine());
  });
  if (motion) { const r = panel.getBoundingClientRect(); rings(r.left + r.width / 2, r.top + r.height / 2); }
  updateMap(); undoButton(true);
}
// The pick on the reveal (Dec 9). No percentage: in simulation the engine's number for a single thing runs about ten
// points high, so the card gives the reason and leaves the score out. One tap says how it landed, in the thing's own
// answers from the bank ("Haven’t seen it, I’d watch" → "I’d watch"), and it is logged as that answer to that thing:
// it saves, replays and undoes like any other. Up to three picks a visit; each one reads the answers before it.
let pickSlot = null;
const PICK_MAX = 3;
const PICK_SAID = { love: 'Knew it. That one’s yours.', want: 'Good. I’ll remember you’d try it.', pass: 'Noted. I won’t pick it again.', nope: 'Noted. I won’t pick it again.' };
function pickAnswers(kind) {
  const opts = bank.answers[kind] || bank.answers.thing, by = v => opts.find(o => o.value === v);
  const short = t => { const x = t.includes(', ') ? t.slice(t.indexOf(', ') + 2) : t; return x[0].toUpperCase() + x.slice(1); };
  const yes = by('love'), want = by('want'), no = by('pass') || by('nope');
  return [yes && { value: 'love', label: yes.label }, want && { value: 'want', label: short(want.label) }, no && { value: no.value, label: short(no.label) }].filter(Boolean);
}
function paintPick(fp) {
  const { m, done } = pickSlot, r = el('div', 'pick-r'), tx = el('div'), why = el('p', null, fp.why), row = el('div', 'pick-a');
  tx.append(el('small', null, `${fp.verb} · ${fp.areaName}`), el('b', null, fp.n));
  r.append(pic(fp.img), tx);
  for (const o of pickAnswers(fp.kind)) {
    const bt = el('button', 'pick-b', o.label); bt.type = 'button'; bt.dataset.pickAns = o.value;
    bt.onclick = () => pickAnswer(fp, o.value, why, row);
    row.append(bt);
  }
  m.replaceChildren(el('h4', null, done.length ? 'Another pick' : 'Your first pick'), r, why, row);
}
function pickAnswer(fp, value, why, row) {
  if (busy || !pickSlot?.m.isConnected) return;
  const card = E.cardFor(S, 'react:' + fp.id); if (!card) return;
  // no timing with it: they were reading the screen, not weighing this one (so it never turns into a "you took a while")
  E.answer(S, card, value, { ms: 0, at: Math.round(performance.now() - (window.__playT0 || 0)) });
  if (S.coreDone) countToday(dayKey(card.id));
  saveLocal(); pickSlot.done.push(card.id);
  sfx(value === 'love' ? 'hit' : value === 'want' ? 'tap2' : 'meh');
  if (value === 'love') { const b = pickSlot.m.getBoundingClientRect(); rings(b.left + b.width / 2, b.top + b.height / 2); buzz([14, 50, 22]); }
  why.textContent = PICK_SAID[value] || PICK_SAID.pass; why.classList.add('said'); why.dataset.pickSaid = value;
  const next = pickSlot.done.length < PICK_MAX ? E.firstPick(S, { skip: pickSlot.skip }) : null;
  row.replaceChildren();
  if (next) {
    const bt = el('button', 'pick-b again', 'Another pick'); bt.type = 'button'; bt.dataset.pickNext = '';
    bt.onclick = () => { if (busy || !pickSlot?.m.isConnected) return; sfx('card'); paintPick(next); fit(); };
    row.append(bt);
  } else row.remove();
  updateMap([fp.area]); undoButton(true); fit();
  count('pick_answer', { value, n: pickSlot.done.length });
}
// Save (Martin, Oct 29): no switches to flip. They agreed by playing; anything can be forgotten later in the account.
async function showFinish() {
  cur = null; keyHandler = null;
  // signed in (Martin, Oct 29 10:55 PM): never "Create account", the one obvious path is Save to your map
  me = await meP;
  const fresh = S.answers - savedCards, ended = S.ended;
  await swap(b => {
    b.classList.add('pl-finish');
    b.append(el('p', 'pl-eyebrow g', `${E.status(S).pct}% of you, figured out`), heading('Save your map.', 'pl-q'));
    const early = `You’ve answered ${S.answers === 1 ? 'one question' : S.answers + ' questions'}, so this is an early read. Save now and keep going any time.`;
    const lead = savedCards
      ? (fresh > 0 ? `${fresh} new answer${fresh === 1 ? '' : 's'} since you last saved. ${me ? 'Save them and they join your map.' : 'Sign in and they join the map on your account.'}` : 'Everything here is already on your account. Keep going any time.')
      : S.answers < 20 ? early
      : `${S.answers} answers. ${me ? 'Save them and they join your map.' : 'Save them and your map opens in your account.'}`;
    b.append(el('p', 'lead', lead));
    const act = el('div', 'pl-actions');
    if (me) {
      const go = el('button', 'btn pri xl', savedCards && fresh <= 0 ? 'Open your map' : 'Save to your map'); go.type = 'button'; go.onclick = () => handoff('login');
      act.append(go);
    } else {
      const go = el('button', 'btn pri xl', 'Create account'); go.type = 'button'; go.onclick = () => handoff('signup');
      const login = el('button', 'btn', 'I have an account'); login.type = 'button'; login.onclick = () => handoff('login');
      act.append(go, login);
    }
    if (!ended) { const back = el('button', 'btn plain', 'Keep answering'); back.type = 'button'; back.onclick = () => advance(); act.append(back); }
    b.append(act);
    // always: take your data with you, or use it in your own AI
    const more = el('div', 'pl-more');
    const dl = el('button', 'glass mini more-c'); dl.type = 'button'; dl.append(pic(bank.guessArt?.download), el('b', null, 'Download my answers'), el('small', null, 'Everything you answered, as a file you keep.'));
    dl.onclick = download;
    const ai = el('a', 'glass mini more-c'); ai.href = `${D.live || 'https://neocast.live'}/start?path=headstart`; ai.append(pic(bank.guessArt?.ai), el('b', null, 'Use it with your AI'), el('small', null, 'Add Neocast to Claude or ChatGPT as a connector, and your assistant can use your map.'));
    const pc = el('button', 'glass mini more-c'); pc.type = 'button'; pc.dataset.share = '';
    const pcl = el('b', null, pal ? 'Send yours back' : 'Compare with a friend'); pcl.dataset.lbl = '';
    pc.append(pic(bank.guessArt?.share), pcl, el('small', null, 'Send your card. They play, then you see how alike you are.'));
    pc.dataset.label = pal ? 'Send yours back' : 'Compare with a friend';
    const fine2 = el('p', 'pl-fine pal-note');
    pc.onclick = () => sharePal();
    more.append(pc, dl, ai); b.append(more, fine2);
    // Dec 9: an account made by the date keeps the founding price when paid plans open (the terms are on the page)
    if (!me && D.founding && Date.now() < Date.parse(D.founding.until)) { const fd = el('p', 'pl-fine fd-line'), a = el('a', null, 'What that means'); fd.dataset.founding = ''; a.href = '/play/founding/'; fd.append(`Create your account by ${D.founding.by} and you’re a founding member. `, a); b.append(fd); }
    const first = firstName(me);
    b.append(el('p', 'pl-fine', me
      ? `You’re signed in${first ? ' as ' + first : ''}. These answers join the map on your account. You can download or forget everything any time.`
      : 'Made from your answers, nothing else. Free. Sign up with Google or email. If you already have a map, these answers join it. You can download or forget everything any time.'));
    b.append(creditsLine());
  });
}
// the picture credits: a corner link on a computer; on a phone, a line at the end of the reveal and the save screen
function creditsLine() { const p = el('p', 'pl-fine pl-cr-m'), a = el('a', null, 'Image credits'); a.href = '/play/credits.html'; p.append(a); return p; }
function download() {
  const data = { v: 1, bank: bank.v, savedAt: new Date().toISOString(), answers: S.answers, log: E.toLog(S), profile: E.profile(S, { v2: true }) };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = `neocast-life-map-${today()}.json`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
// the hand-off to the app: it signs the person up (or in), saves this to their account (joining a map already there)
// and opens the map
function handoff(auth) {
  count('save_click', { how: auth, answers: S.answers });
  savedCards = S.answers; savedAtMs = Date.now(); saveLocal();
  const payload = {
    v: 1, savedAt: Date.now(), bank: bank.v,
    log: E.toLog(S),
    profile: E.profile(S, { v2: !!D.v2 }),
    memories: E.memories(S).map(({ category, subject, polarity }) => ({ category, subject, polarity })),
  };
  const tb = E.tastebud(S); if (tb) payload.tastebud = tb;
  location.assign(`${D.sesh}/app/onboarding/life?resume=1&handoff=${auth}#life=${encodeURIComponent(JSON.stringify(payload))}`);
}

// ---------------------------------------------------------------- start
function resumeGame() { window.__playT0 = performance.now() - (S.log.at(-1)?.at || 0); sfx('start'); advance(); }
async function intro(resume) {
  cur = null;
  await swap(b => {
    b.classList.add('pl-intro');
    if (resume) {
      const fresh = S.answers - savedCards;
      b.append(heading('Welcome back.', ''), el('p', 'lead', `You’re ${resume.answers} answers in.${savedCards && fresh > 0 ? ` ${fresh} of them ${fresh === 1 ? 'isn’t' : 'aren’t'} saved to your account yet.` : ''}${pal ? ' Your friend’s map is waiting at the end.' : ''} Pick up where you left off?`));
      const act = el('div', 'pl-actions');
      const go = el('button', 'btn pri xl', 'Keep going'); go.type = 'button'; go.onclick = resumeGame;
      const sv = el('button', 'btn', savedCards && fresh > 0 ? `Save ${fresh} new` : saveText()); sv.type = 'button'; sv.onclick = () => showFinish();
      // Start over is back (Martin, 10:55 PM), as the quiet third choice, and it always asks first: one stray click
      // never throws away the answers on this device (he lost 485 to one before)
      const over = el('button', 'btn plain', 'Start over'); over.type = 'button'; over.dataset.over = ''; over.onclick = () => confirmOver();
      act.append(go, sv, over); b.append(act);
      return;
    }
    const h = el('h1'); h.append(...wordsOf('Let’s map your')); h.append(' '); const m = el('span', 'w'), wi = el('span', 'wi gt', 'life.'); wi.style.setProperty('--i', 3); m.append(wi); h.append(m);
    if (pal) b.append(el('p', 'pl-eyebrow g pal-e', 'A friend sent you their map'));
    b.append(h, el('p', 'lead', pal
      ? 'Play yours, and at the end you’ll see how alike you two are. No apps to connect. No passwords.'
      : 'No apps to connect. No passwords. Answer on instinct, and I’ll guess things you never told me.'));
    // Nov 26: the game starts as a dare, with the little it can already see (the device and the clock, nothing else)
    const mt = readMeta(), now = new Date(), hr = now.getHours();
    const when = hr < 5 ? 'the middle of the night' : `${now.toLocaleDateString('en-US', { weekday: 'long' })} ${hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : hr < 21 ? 'evening' : 'night'}`;
    const know = el('p', 'pl-know'); know.append(el('i', 'dot'), el('span', null, pal?.g
      ? `I guessed ${pal.g[0]} of ${pal.g[1]} things about your friend. All I know about you: you’re on ${mt.device}.`
      : `All I know so far: you’re on ${mt.device}, and it’s ${when} where you are.`)); b.append(know);
    const facts = el('div', 'facts'); ['About five minutes', 'Save and start any time', pal ? 'Compare at the end' : 'Private to your account'].forEach(x => facts.append(el('span', null, x))); b.append(facts);
    const act = el('div', 'pl-actions');
    const go = el('button', 'btn pri xl', 'Try me'); go.type = 'button'; go.innerHTML = 'Try me<svg class="arw" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/></svg>';
    go.onclick = () => { window.__playT0 = performance.now(); sfx('start'); count('game_start', { friend: pal ? 1 : 0 }); advance(); };
    act.append(go); b.append(act);
    // Dec 9: two short ways in for someone without five minutes
    if (!pal) {
      const quick = el('p', 'pl-quick'); quick.dataset.quick = ''; quick.append('Short on time?');
      for (const [href, label, cls] of [['/play/rewind/', 'Your 2026, rewound', ''], ['/play/daily/', 'Today’s call', 'q2']]) { const a = el('a', cls); a.href = href; a.append(el('i'), label); quick.append(a); }
      b.append(quick);
    }
  });
  keyOnce(k => { if (k === 'Enter') { stage.querySelector('.btn.pri')?.click(); return true; } });
}
// Are you sure? It says how many answers go, and that saved ones stay; Keep going is the default (Enter, Escape)
async function confirmOver() {
  cur = null; keyHandler = null;
  const n = S.answers;
  let keep = null;
  await swap(b => {
    b.classList.add('pl-intro', 'pl-over');
    b.append(heading('Start over?', ''), el('p', 'lead', `This clears your ${n === 1 ? 'one answer' : n + ' answers'} on this device. Answers you already saved to your account stay there.`));
    const act = el('div', 'pl-actions');
    const over = el('button', 'btn xl', 'Start over'); over.type = 'button'; over.dataset.overYes = ''; over.onclick = () => startOver();
    keep = el('button', 'btn pri xl', 'Keep going'); keep.type = 'button'; keep.onclick = resumeGame;
    act.append(over, keep); b.append(act);
  });
  keep.focus({ preventScroll: true });
  // Enter keeps going unless Start over itself has the focus
  keyOnce(k => { const f = document.activeElement; if (k === 'Escape' || (k === 'Enter' && (f === keep || !f?.closest('button,a')))) { resumeGame(); return true; } });
}
function startOver() {
  if (busy) return;
  clearLocal();
  S = E.session({ seed: (Math.random() * 1e9) | 0, meta: readMeta() });
  savedCards = 0; savedAtMs = 0; lastLane = null; shown.clear(); revealCounted = false;
  updateMap(); mountMap(true);
  intro(null);
}
async function boot() {
  const r = await fetch(D.bank); if (!r.ok) throw Error('bank');
  bank = await r.json();
  for (const c of bank.credits || []) credits.set(c.id, c);
  E = createEngine(bank);
  pal = readPal(); if (pal) count('friend_open');
  const cont = readContinue(), local = cont ? null : readLocal();
  const meta = readMeta();
  if (cont) {
    S = E.session({ seed: (Math.random() * 1e9) | 0, meta, log: cont.log });
  } else if (local) {
    // an older question bank replays too: answers to questions that left the bank are skipped, nothing else is lost
    S = E.session({ seed: local.seed, meta: local.meta || meta, log: local.log });
    savedCards = Math.min(S.answers, local.saved || 0); savedAtMs = local.savedAtMs || 0;
  } else S = E.session({ seed: (Math.random() * 1e9) | 0, meta });
  window.__play = { E, get S() { return S; }, get daily() { return daily; }, step, showFinish, showReward, download, show: async id => { const c = E.cardFor(S, id); if (c) await showCard(c); return !!c; }, showReading, showReveal, showCard, undo, snd: SND, story: () => E.story(S), get pal() { return pal; }, palCode: () => palCode(E.profile(S)), myCard, palMatch: () => palMatch(E.profile(S)) };
  dots(0); updateMap(); mountMap(true);
  // the first chapter's pictures, ahead of time
  for (const c of bank.cards) if (c.type === 'tt') for (const o of c.opts) if (o.img && o.img.startsWith('e/')) { const i = new Image(); i.src = D.base + o.img + '.webp'; }
  const save = $('[data-save]'); if (save) save.onclick = () => { sfx('done'); showFinish(); };
  const snd = $('[data-sound]'); if (snd) { SND.paint(); snd.onclick = () => { SND.unlock(); SND.set(!SND.on); if (SND.on) sfx('tap2'); }; }
  const un = $('[data-undo]'); if (un) un.onclick = () => undo();
  meP.then(u => { me = u; showMe(u); saveLabel(); });
  saveLabel();
  // the progress strip frosts only once something scrolls under it
  const frost = () => { stageWrap.classList.toggle('scrolled', stageWrap.scrollTop > 2); moreBelow(); };
  stageWrap.addEventListener('scroll', frost, { passive: true });
  if (cont) { saveLocal(); window.__playT0 = performance.now() - (S.log.at(-1)?.at || 0); step(); return; }
  intro(S.answers ? { answers: S.answers } : null);
}
boot().catch(e => {
  stage.replaceChildren();
  const p = el('p', 'pl-err', 'The game couldn’t load. Refresh to try again.'); stage.append(p);
  if (window.console) console.warn('play', e && e.message);
});
