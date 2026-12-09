// neocast.us/play/rewind: Your 2026, rewound (Dec 9 2026). Ten questions about the year, with calls sealed before the
// answers; three cards to keep; one call about 2027 that opens on January 1. Everything is made from the answers
// given here and stays in this browser. Nothing is sent anywhere. If the life map game was played on this device, its
// map sharpens the calls (read only).
import { $, el, sleep, wait, motion, heading, tint, store, makeSound, drawCard, openSheet, count } from './kit.mjs?v=042d5d4f';

const D = JSON.parse($('#solo-data').textContent);
const KEY = 'neocast.rewind.2026', GAME = 'neocast.play.v1';
const stage = $('[data-card]'), wrap = $('[data-stage]');
const SND = makeSound(D.sfx), sfx = (k, o) => SND.play(k, o);
const pic = (code, cls = '') => { const i = new Image(); i.className = 'ic ' + cls; i.alt = ''; i.decoding = 'async'; i.draggable = false; i.src = D.base + 'e/' + code + '.webp'; return i; };
const onUs = /(^|\.)neocast\.us$/i.test(location.hostname);
const SHORT = onUs ? 'neocast.us/rewind' : location.host + '/play/rewind', LINK = onUs ? 'https://neocast.us/rewind' : location.origin + '/play/rewind/';
const OPENS = new Date(2027, 0, 1).getTime();

// ---------------------------------------------------------------- the year's parts: what to name, what to call
// tt: the this-or-that about the thing they named. l / r: [label, picture, the line on the card]. base: how often I
// expect the left answer before I know anything (my own estimates; never shown as numbers).
const AREAS = [
  { k: 'shows', n: 'Shows', e: '1f4fa', ask: 'The show you couldn’t stop watching.', it: 'that show', next: 'find a show nobody you know is watching yet',
    tt: { q: 'New to you, or a rewatch?', l: ['New to me', '2728', 'New to you this year.'], r: ['A rewatch', '1f501', 'A rewatch. Comfort won.'], base: .68, t: [['novel', 1.3], ['nostalgia', -1]] } },
  { k: 'movies', n: 'Movies', e: '1f37f', ask: 'The movie you’re still thinking about.', it: 'that movie', next: 'start going to the movies again',
    tt: { q: 'In a theater, or on the couch?', l: ['In a theater', '1f39f-fe0f', 'Seen on the big screen.'], r: ['On the couch', '1f6cb-fe0f', 'Watched from the couch.'], base: .45, t: [['social', 1]] } },
  { k: 'music', n: 'Music', e: '1f3a7', ask: 'The song you couldn’t skip.', it: 'that song', next: 'fall for an artist you haven’t heard yet',
    tt: { q: 'New this year, or an old one?', l: ['New this year', '2728', 'New this year.'], r: ['An old one', '1f4bf', 'An old one that came back.'], base: .55, t: [['novel', 1.2], ['nostalgia', -1]] } },
  { k: 'games', n: 'Games', e: '1f3ae', ask: 'The game that ate your hours.', it: 'that game', next: 'get hooked on a game you said you’d never play',
    tt: { q: 'Solo, or with friends?', l: ['Solo', '1f464', 'Played solo.'], r: ['With friends', '1f465', 'Played with friends.'], base: .52, t: [['social', -1.2]] } },
  { k: 'food', n: 'Food', e: '1f35c', ask: 'The meal you’d order again right now.', it: 'that meal', next: 'learn to cook one dish properly',
    tt: { q: 'Made at home, or out?', l: ['Made at home', '1f373', 'Made at home.'], r: ['Out', '1f37d-fe0f', 'Worth going out for.'], base: .3, t: [['social', -1], ['create', .6]] } },
  { k: 'trips', n: 'Trips', e: '2708-fe0f', ask: 'The place you’d go back to.', it: 'that place', next: 'take a trip you haven’t planned yet',
    tt: { q: 'Planned for months, or last minute?', l: ['Planned for months', '1f4c5', 'Planned for months.'], r: ['Last minute', '26a1', 'Booked last minute.'], base: .62, t: [['plan', 1.6]] } },
  { k: 'moving', n: 'Moving', e: '1f3c3', ask: 'What kept you moving.', it: 'what kept you moving', next: 'find a new way to move',
    tt: { q: 'On your own, or with people?', l: ['On my own', '1f464', 'Just you.'], r: ['With people', '1f91d', 'With your people.'], base: .55, t: [['social', -1.2]] } },
  { k: 'books', n: 'Books', e: '1f4da', ask: 'The book you finished fastest.', it: 'that book', next: 'read more than you did this year',
    tt: { q: 'On paper, or not?', l: ['Paper', '1f4d6', 'Read on paper.'], r: ['Screen or audio', '1f4f1', 'On a screen or in your ears.'], base: .6, t: [['tech', -.8]] } },
  { k: 'podcasts', n: 'Podcasts', e: '1f399-fe0f', ask: 'The podcast you never skipped.', it: 'that podcast', next: 'find a podcast you’ll quote to people',
    tt: { q: 'On the move, or sitting still?', l: ['On the move', '1f6b6', 'Listened on the move.'], r: ['Sitting still', '2615', 'Listened sitting still.'], base: .75, t: [['active', .8]] } },
  { k: 'nights', n: 'Nights out', e: '1faa9', ask: 'The night you’d live again.', it: 'that kind of night', next: 'have more nights out than this year',
    tt: { q: 'Big crowd, or small table?', l: ['Big crowd', '1f3a4', 'A big crowd.'], r: ['Small table', '1f377', 'A small table.'], base: .48, t: [['social', .9], ['thrill', .5]] } },
  { k: 'making', n: 'Making things', e: '1f3a8', ask: 'The thing you made.', it: 'what you made', next: 'make something with your hands',
    tt: { q: 'For you, or for someone else?', l: ['For me', '1f64b', 'Made for you.'], r: ['For someone else', '1f381', 'Made for someone else.'], base: .6, t: [] } },
  { k: 'sports', n: 'Sports', e: '1f3c6', ask: 'The game you’ll remember.', it: 'that game', next: 'pick up a team you don’t follow yet',
    tt: { q: 'In the stands, or on a screen?', l: ['In the stands', '1f3df-fe0f', 'You were there.'], r: ['On a screen', '1f4fa', 'Watched on a screen.'], base: .3, t: [['social', .6], ['spend', .5]] } },
];
const A = new Map(AREAS.map(a => [a.k, a]));
const OUT = { q: '2026 was more…', l: ['Going out', '1f303'], r: ['Staying in', '1f3e0'] };
const MODE = { q: 'More of the usual, or something new?', l: ['The usual', '1f501'], r: ['Something new', '1f680'] };
const WORDS = [['Busy', '23f0'], ['Calm', '1f60c'], ['Chaotic', '1f300'], ['Lucky', '2b50'], ['Hard', '1f327-fe0f'], ['Fun', '1f973'], ['New', '1f331'], ['Steady', '2696-fe0f']];
const HIT = ['Called it.', 'That’s what I wrote down.', 'I had a feeling.', 'Right again.', 'Knew it.'];
const MISS = ['You got me.', 'Not what I wrote down.', 'Didn’t see that coming.', 'One for you.', 'Fair. I was wrong.'];
const fresh = () => ({ v: 1, picks: [], names: {}, tt: {}, out: null, mode: null, word: null, calls: { n: 0, h: 0 }, done: false, at: 0 });
let R = fresh(), busy = false, keyFn = null;

// ---------------------------------------------------------------- the map from the game on this device, if there is one
let traits = null, traitNames = null;
async function readGame() {
  let d = null; try { d = JSON.parse(localStorage.getItem(GAME) || 'null'); } catch (e) {}
  if (!d || d.v !== 1 || !Array.isArray(d.log) || d.log.length < 15) return;
  try {
    const [{ createEngine }, bank] = await Promise.all([import(D.engine), fetch(D.bank).then(r => r.json())]);
    const E = createEngine(bank), S = E.session({ seed: d.seed, meta: d.meta || {}, log: d.log });
    traits = Object.fromEntries(E.profile(S).traits.filter(t => t.conf >= .2).map(t => [t.k, t.v]));
    traitNames = new Map(bank.traits.map(t => [t.k, t]));
  } catch (e) { traits = null; }
}
const gameP = readGame();

// ---------------------------------------------------------------- the calls
const logit = p => Math.log(p / (1 - p));
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// which way I lean on a question, and why when the reason is theirs: x > 0 is the left answer
function lean(key) {
  const why = [], t = k => traits?.[k] || 0, has = k => R.picks.includes(k), a = k => R.tt[k];
  const tr = (k, w) => { const v = w * t(k), n = traitNames?.get(k); if (n && Math.abs(v) >= .25) why.push([v, `Your map says you’re ${t(k) >= 0 ? n.yhi : n.ylo}.`]); return v; };
  let x = 0;
  if (key === 'out') {
    x = logit(.42) + tr('social', 1.6);
    const outs = ['nights', 'trips', 'sports', 'moving'].filter(has), ins = ['shows', 'games', 'books', 'podcasts'].filter(has);
    x += .45 * outs.length - .4 * ins.length;
    if (outs.length >= 2) why.push([.9, `${list(outs.map(k => A.get(k).n))} in your three. That’s a year out of the house.`]);
    else if (outs.length === 1 && !ins.length) why.push([.45, `You put ${A.get(outs[0]).n} in your three.`]);
    if (ins.length >= 2) why.push([-.8, `${list(ins.map(k => A.get(k).n))} in your three. That’s a year indoors.`]);
    x += (a('movies') === 'l' ? .3 : 0) + (a('games') === 'r' ? .25 : 0) + (a('nights') === 'l' ? .3 : 0) + (a('sports') === 'l' ? .3 : 0) + (a('food') === 'r' ? .2 : a('food') === 'l' ? -.25 : 0);
  } else if (key === 'mode') {
    x = tr('novel', -1.2) + tr('nostalgia', .9);
    const same = [[a('shows') === 'r', 'a rewatch'], [a('music') === 'r', 'an old song'], [a('trips') === 'l', 'a trip planned for months']].filter(s => s[0]).map(s => s[1]);
    const newer = [[a('shows') === 'l', 'a new show'], [a('music') === 'l', 'a new song'], [a('trips') === 'r', 'a last-minute trip']].filter(s => s[0]).map(s => s[1]);
    x += .5 * same.length - .4 * newer.length;
    if (same.length >= 2 || (same.length && !newer.length)) why.push([.5 * same.length, `${cap(list(same))}. You like what you know.`]);
    if (newer.length >= 2 || (newer.length && !same.length)) why.push([-.4 * newer.length, `${cap(list(newer))}. You went looking this year.`]);
  } else {
    const c = A.get(key).tt; x = logit(c.base);
    for (const [k, w] of c.t) x += tr(k, w);
    if (key === 'movies' && has('nights')) x += .35;
    if (key === 'food' && has('making')) { x += .5; why.push([.5, 'You make things. I’m betting you made this too.']); }
    if (key === 'books' && has('podcasts')) { x -= .4; why.push([-.4, 'Podcasts in your three. You like things in your ears.']); }
    if (key === 'games' && has('nights')) x -= .3;
  }
  const v = x >= 0 ? 'l' : 'r', sgn = v === 'l' ? 1 : -1;
  const w = why.filter(y => y[0] * sgn > 0).sort((p, q) => Math.abs(q[0]) - Math.abs(p[0]))[0];
  return { v, p: 1 / (1 + Math.exp(-Math.abs(x))), why: w ? w[1] : null };
}

// ---------------------------------------------------------------- screens
const steps = () => ['areas', ...R.picks.flatMap(k => ['name:' + k, 'tt:' + k]), 'tt:out', 'tt:mode', 'word'];
function paintHud(i) {
  const pr = $('[data-prog]'); pr.replaceChildren(); for (let j = 0; j < 10; j++) pr.append(el('i', j < i ? 'on' : ''));
  pr.setAttribute('aria-label', `Question ${Math.min(10, i + 1)} of 10`);
  const sc = $('[data-score]'); sc.hidden = !R.calls.n; $('[data-score-me]').textContent = R.calls.h; $('[data-score-you]').textContent = R.calls.n - R.calls.h;
}
// a screen that runs past the window tightens step by step (data-fit 1 to 3); on a computer, if it still doesn't fit,
// the whole screen scales down until it does (the game's rule: no scrolling on the web)
function fit(box) {
  box.removeAttribute('data-fit'); box.style.zoom = '';
  const room = () => wrap.clientHeight - stage.offsetTop - parseFloat(getComputedStyle(stage).paddingTop) - parseFloat(getComputedStyle(stage).paddingBottom) + 4;
  for (let lv = 1; lv <= 3 && box.offsetHeight > room(); lv++) box.dataset.fit = lv;
  const n = box.offsetHeight, r = room();
  if (n > r && innerWidth >= 900) box.style.zoom = String(Math.max(.7, Math.floor(r / n * 995) / 1000));
}
async function swap(build) {
  const old = stage.firstElementChild;
  if (old && motion) { old.classList.add('leave'); await sleep(220); }
  const box = el('div', 'pl-in' + (motion ? ' enter' : ''));
  build(box);
  const imgs = [...box.querySelectorAll('img')].filter(i => !i.complete);
  if (imgs.length) await Promise.race([Promise.all(imgs.map(i => i.decode().catch(() => {}))), sleep(450)]);
  stage.replaceChildren(box); fit(box); wrap.scrollTop = 0; busy = false; keyFn = null;
  return box;
}
addEventListener('resize', () => { const b = stage.firstElementChild; if (b) fit(b); });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[data-sheet]')) return;
  if (e.target.closest('input') && e.key !== 'Enter') return;
  if (keyFn && keyFn(e.key)) e.preventDefault();
});
const save = () => store.set(KEY, R);
function next() {
  if (busy) return; busy = true;
  const all = steps();
  if (R.picks.length < 3) return showAreas();
  for (const s of all.slice(1)) {
    const [kind, k] = s.split(':');
    if (kind === 'name' && !(k in R.names)) return showName(k, all.indexOf(s));
    if (kind === 'tt' && k === 'out' && !R.out) return showTT('out', OUT, all.indexOf(s));
    if (kind === 'tt' && k === 'mode' && !R.mode) return showTT('mode', MODE, all.indexOf(s));
    if (kind === 'tt' && A.has(k) && !R.tt[k]) return showTT(k, A.get(k).tt, all.indexOf(s));
    if (kind === 'word' && !R.word) return showWord(all.indexOf(s));
  }
  R.done = true; R.at = R.at || Date.now(); save();
  count('rewind_finish', { called: R.calls.h, of: R.calls.n });
  return showResult(true);
}

async function showIntro() {
  paintHud(0);
  await swap(b => {
    b.classList.add('pl-intro');
    b.append(el('p', 'pl-eyebrow g', 'December 2026'), heading('Your 2026, rewound.', ''));
    b.append(el('p', 'lead', 'Ten questions. Three cards to keep. I’ll call some of your answers before you give them.'));
    const facts = el('div', 'facts'); ['About a minute', 'Nothing to connect', 'Stays on this device'].forEach(x => facts.append(el('span', null, x))); b.append(facts);
    const act = el('div', 'pl-actions'), go = el('button', 'btn pri xl'); go.type = 'button'; go.dataset.go = '';
    go.innerHTML = 'Rewind<svg class="arw" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/></svg>';
    go.onclick = () => { sfx('start'); count('rewind_start'); next(); }; act.append(go); b.append(act);
  });
  keyFn = k => { if (k === 'Enter') { stage.querySelector('[data-go]')?.click(); return true; } };
}
async function showAreas() {
  paintHud(0);
  const box = await swap(b => {
    b.append(el('p', 'pl-eyebrow', 'Question 1 of 10'));
    const q = el('h1', 'pl-q', 'What filled your 2026?'); q.tabIndex = -1; b.append(q, el('p', 'pl-sub', 'Pick the three that made the year.'));
    const grid = el('div', 'tiles so-areas pl-body'); grid.dataset.areas = '';
    for (const a of AREAS) {
      const t = el('button', 'tl'); t.type = 'button'; t.dataset.k = a.k; t.setAttribute('aria-pressed', 'false');
      t.append(pic(a.e), el('span', null, a.n), el('i', 'bd', '✓'));
      t.onclick = () => {
        const i = R.picks.indexOf(a.k);
        if (i >= 0) R.picks.splice(i, 1); else if (R.picks.length < 3) R.picks.push(a.k); else return;
        sfx(i >= 0 ? 'tap' : 'pick'); paint();
      };
      grid.append(t);
    }
    b.append(grid);
    const foot = el('div', 'pl-foot'), meta = el('span', 'meta'), go = el('button', 'btn pri', 'That’s my year'); go.type = 'button'; go.dataset.go = '';
    go.onclick = () => { if (R.picks.length === 3) { sfx('done'); save(); next(); } };
    foot.append(meta, go); b.append(foot);
    function paint() {
      grid.classList.toggle('full', R.picks.length >= 3);
      for (const t of grid.children) { const on = R.picks.includes(t.dataset.k); t.classList.toggle('st1', on); t.setAttribute('aria-pressed', on ? 'true' : 'false'); }
      const left = 3 - R.picks.length; meta.textContent = left ? `${left} to go` : 'Three picked'; go.disabled = left > 0; go.style.opacity = left ? .45 : 1;
    }
    paint();
  });
  box.querySelector('.pl-q').focus({ preventScroll: true });
  keyFn = k => { if (k === 'Enter') { box.querySelector('[data-go]').click(); return true; } };
}
async function showName(k, i) {
  paintHud(i);
  const a = A.get(k);
  const box = await swap(b => {
    b.append(el('p', 'pl-eyebrow', `Question ${i + 1} of 10 · ${a.n}`));
    const row = el('div', 'so-qart'), q = el('h1', 'pl-q', a.ask); row.append(pic(a.e), q); b.append(row);
    const f = el('form', 'so-name pl-body'); f.noValidate = true;
    const inp = el('input', 'so-input'); inp.type = 'text'; inp.maxLength = 40; inp.placeholder = 'Name it'; inp.autocomplete = 'off'; inp.enterKeyHint = 'next'; inp.setAttribute('aria-label', a.ask); inp.dataset.name = '';
    const foot = el('div', 'pl-actions'); foot.style.marginTop = '0';
    const go = el('button', 'btn pri', 'Next'); go.type = 'submit';
    const skip = el('button', 'btn plain', 'Skip'); skip.type = 'button'; skip.dataset.skip = '';
    const done = v => { R.names[k] = v; save(); sfx('tap2'); next(); };
    f.onsubmit = e => { e.preventDefault(); done(inp.value.replace(/\s+/g, ' ').trim().slice(0, 40)); };
    skip.onclick = () => done('');
    foot.append(go, skip); f.append(inp, foot); b.append(f);
  });
  const inp = box.querySelector('input');
  if (matchMedia('(hover:hover) and (pointer:fine)').matches) inp.focus({ preventScroll: true });
}
async function showTT(key, c, i) {
  paintHud(i);
  await Promise.race([gameP.catch(() => {}), wait(700)]);
  const call = lean(key), named = A.has(key) ? R.names[key] : '';
  const box = await swap(b => {
    b.classList.add('pl-sealedq');
    const seal = el('p', 'pl-seal'); seal.append(el('i', 'cardback'), el('span', null, 'My call is sealed.')); b.append(seal);
    b.append(el('p', 'pl-eyebrow', `Question ${i + 1} of 10${named ? ' · ' + named : A.has(key) ? ' · ' + A.get(key).n : ''}`));
    const q = el('h1', 'pl-q', c.q); q.tabIndex = -1; b.append(q);
    const row = el('div', 'tt pl-body'), nodes = {};
    for (const side of ['l', 'r']) {
      const [label, e] = c[side], n = el('button', 'tt-o'); n.type = 'button'; n.dataset.v = side; n.style.setProperty('--tint', tint(label));
      n.append(el('span', 'bg'), pic(e), el('b', null, label));
      n.onclick = () => settle(side);
      row.append(n); nodes[side] = n;
    }
    b.append(row);
    const line = el('p', 'so-line'); line.setAttribute('aria-live', 'polite'); b.append(line);
    let done = false;
    async function settle(v) {
      if (done) return; done = true;
      const hit = v === call.v, said = `I called ${c[call.v][0]}.`;
      if (key === 'out') R.out = v; else if (key === 'mode') R.mode = v; else R.tt[key] = v;
      R.calls.n++; if (hit) R.calls.h++; save();
      nodes[v].classList.add('sel'); nodes.l.disabled = nodes.r.disabled = true;
      await sleep(260);
      nodes[call.v].append(el('i', 'call-tag', 'My call'));
      seal.classList.add('open', hit ? 'hit' : 'miss'); seal.lastChild.textContent = said + (hit && call.why ? ' ' + call.why : '');
      line.textContent = (hit ? HIT : MISS)[(R.calls.n - 1) % 5];
      sfx(hit ? 'hit' : 'miss'); try { navigator.vibrate?.(hit ? [12, 40, 18] : 20); } catch (e) {}
      paintHud(i + 1);
      await wait(hit && call.why ? 2300 : 1500);
      next();
    }
  });
  box.querySelector('.pl-q').focus({ preventScroll: true });
  keyFn = k => { if (k === 'ArrowLeft') { box.querySelector('[data-v="l"]').click(); return true; } if (k === 'ArrowRight') { box.querySelector('[data-v="r"]').click(); return true; } };
}
async function showWord(i) {
  paintHud(i);
  const box = await swap(b => {
    b.append(el('p', 'pl-eyebrow', 'Question 10 of 10'));
    const q = el('h1', 'pl-q', 'One word for your 2026.'); q.tabIndex = -1; b.append(q);
    const grid = el('div', 'tiles so-areas so-words pl-body');
    for (const [w, e] of WORDS) {
      const t = el('button', 'tl'); t.type = 'button'; t.dataset.w = w; t.append(pic(e), el('span', null, w));
      t.onclick = () => { if (R.word) return; R.word = w; t.classList.add('st1'); sfx('pick'); save(); setTimeout(next, motion ? 420 : 40); };
      grid.append(t);
    }
    b.append(grid);
  });
  box.querySelector('.pl-q').focus({ preventScroll: true });
}

// ---------------------------------------------------------------- the result: three cards and one sealed call
const lineOf = k => A.get(k).tt[R.tt[k]][2];
// a card's display line is what they named; unnamed, it's what they told me about it
const titleOf = k => R.names[k] || lineOf(k);
const subOf = k => R.names[k] ? lineOf(k) : '';
// the call about 2027, from this year's answers: back to the favourite for a year of the usual, something they
// didn't pick (out of the house if they stayed in, and the other way round) for a year of the new
function call27() {
  const first = R.picks[0];
  if (R.mode === 'r') {
    const pool = (R.out === 'r' ? ['nights', 'trips', 'sports', 'moving', 'food', 'movies'] : ['books', 'making', 'games', 'podcasts', 'shows', 'music']).filter(k => !R.picks.includes(k));
    const k = pool[(R.word || '').length % pool.length] || AREAS.find(a => !R.picks.includes(a.k)).k;
    return `In 2027 you’ll ${A.get(k).next}. Before summer.`;
  }
  return `In 2027 you’ll go back to ${R.names[first] || A.get(first).it} before March. More than once.`;
}
const cardSpec = (k, i) => ({ w: 1080, h: 1350, lockup: D.lockup, chip: `${i + 1} of 3`, kicker: `My 2026 · ${A.get(k).n}`, art: D.base + 'e/' + A.get(k).e + '.webp',
  title: titleOf(k), sub: subOf(k), note: 'Made from my answers. Nothing else.', foot: 'What was yours?', url: SHORT });
const yearSpec = () => ({ w: 1080, h: 1920, lockup: D.lockup, kicker: 'My 2026, rewound', title: R.word + '.', titleGrad: true, titleSizes: [190, 160, 130], titleLines: 1, sub: 'My year in one word.',
  rows: R.picks.map(k => ({ art: D.base + 'e/' + A.get(k).e + '.webp', label: A.get(k).n, text: R.names[k] || lineOf(k) })), rowH: 168,
  note: `Neocast called ${R.calls.h} of ${R.calls.n} of my answers.`, foot: 'What was your 2026?', url: SHORT });
const shareText = 'My 2026, rewound. Ten questions, three cards. Do yours:';
async function showResult(first) {
  paintHud(10);
  const box = await swap(b => {
    b.classList.add('so-res');
    b.append(el('p', 'pl-eyebrow g', `2026 in one word: ${R.word}`), heading('Your 2026, rewound.', 'pl-q'));
    const cards = el('div', 'so-cards'); cards.dataset.cards = '';
    R.picks.forEach((k, i) => {
      const a = A.get(k), c = el('button', 'so-card glass'); c.type = 'button'; c.dataset.cardK = k; c.style.setProperty('--tint', tint(a.n));
      c.setAttribute('aria-label', `${a.n}: ${titleOf(k)}. Save or share this card`);
      c.append(el('span', 'no', `${i + 1} of 3`), pic(a.e), el('small', null, a.n), el('b', null, titleOf(k)), el('p', null, subOf(k)));
      c.onclick = () => { sfx('tap2'); openSheet({ title: 'Keep this card.', make: () => drawCard(cardSpec(k, i)), name: `my-2026-${k}.png`, text: shareText, url: LINK, note: 'The picture is made on this device. Sharing it is up to you.' }); };
      cards.append(c);
    });
    b.append(cards);
    const mine = R.calls.h, yours = R.calls.n - R.calls.h;
    const vd = el('p', 'so-verdict', `I called ${mine} of your ${R.calls.n} answers. ${mine > yours ? 'I read your year well.' : 'You’re hard to call.'}`);
    if (mine <= yours) vd.append(el('span', 'lg', ' I like that.')); b.append(vd);
    b.append(envelope());
    const act = el('div', 'pl-actions');
    const sh = el('button', 'btn pri xl', 'Share my 2026'); sh.type = 'button'; sh.dataset.share = '';
    sh.onclick = () => { sfx('tap2'); openSheet({ title: 'Your 2026, on one card.', make: () => drawCard(yearSpec()), name: 'my-2026-rewound.png', text: shareText, url: LINK, note: 'The picture is made on this device. Sharing it is up to you.' }); };
    const more = el('a', 'btn', 'Map the rest of me'); more.href = '/play/'; more.dataset.more = '';
    const again = el('button', 'btn plain', 'Start over'); again.type = 'button'; again.dataset.again = '';
    again.onclick = () => { R = fresh(); store.del(KEY); sfx('tap'); showIntro(); };
    act.append(sh, more, again); b.append(act);
    b.append(el('p', 'pl-fine', 'Made from your answers. Nothing else. It stays on this device. Tap a card to keep it.'));
  });
  if (first) sfx('reveal');
  keyFn = k => { if (k === 'Enter') { box.querySelector('[data-share]')?.click(); return true; } };
}
const ENV = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2.6"/><path d="m3.8 7.2 8.2 6 8.2-6"/></svg>';
function envelope() {
  const m = el('div', 'so-env glass'); m.dataset.envelope = '';
  const sealed = new Date(R.at || Date.now()).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const open = () => {
    m.classList.add('open'); m.innerHTML = ENV; const tx = el('div');
    tx.append(el('b', null, call27()), el('small', null, `Sealed on ${sealed}. Come back in December and tell me if I was right.`)); m.append(tx); sfx('reveal');
  };
  m.innerHTML = ENV; const tx = el('div');
  if (Date.now() >= OPENS || window.__rewindOpen) {
    tx.append(el('b', null, 'My call about your 2027 is ready.'), el('small', null, `Sealed on ${sealed}.`));
    const o = el('button', 'btn sm pri', 'Open it'); o.type = 'button'; o.dataset.open = ''; o.onclick = open; m.append(tx, o);
  } else {
    const sm = el('small', null, 'Open it here on January 1.'); sm.append(el('span', 'lg', ' It’s kept on this device.'));
    tx.append(el('b', null, 'I wrote down one thing about your 2027.'), sm); m.append(tx);
  }
  return m;
}

// ---------------------------------------------------------------- start
SND.wire();
const saved = store.get(KEY);
if (saved && saved.v === 1 && Array.isArray(saved.picks)) R = { ...fresh(), ...saved };
window.__rewind = { get R() { return R; }, get traits() { return traits; }, lean, call27, cardSpec, yearSpec, drawCard, showResult };
if (R.done) showResult(false); else if (R.picks.length === 3) next(); else { R = fresh(); showIntro(); }
