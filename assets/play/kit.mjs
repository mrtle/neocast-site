// Shared by the life map game, the 2026 rewind and the daily call (Dec 9 2026): small DOM helpers, the sound player
// for the two short pages, the picture cards people share (drawn in the browser, nothing uploaded) and the share sheet.
export const doc = document.documentElement, motion = doc.classList.contains('motion');
export const $ = (s, r = document) => r.querySelector(s);
export const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
export const sleep = ms => new Promise(r => setTimeout(r, motion ? ms : Math.min(ms, 60)));
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
// a pause that is for reading, so it stays the same with reduced motion
export const wait = ms => new Promise(r => setTimeout(r, ms));
// Counting (Dec 9 2026): the pages name their moments (a game started, a card shared) and pass them here. Nothing
// is counted, and nothing is sent anywhere, until a counter is added to the site (ANALYTICS in source/build.py):
// this only hands the name to a counter that is already on the page. Names and small labels only, never answers.
export function count(name, props) {
  try {
    if (window.umami?.track) window.umami.track(name, props);
    else if (typeof window.plausible === 'function') window.plausible(name, props ? { props } : undefined);
    else if (window.goatcounter?.count) window.goatcounter.count({ path: 'event/' + name, title: name, event: true });
  } catch (e) {}
}
// the person's device, quietly (weak evidence only): the same read the game takes
export function readMeta() {
  const ua = navigator.userAgent || '', now = new Date();
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const device = /iPhone/.test(ua) ? 'an iPhone' : /iPad/.test(ua) || (ios && !/iPhone/.test(ua)) ? 'an iPad' : android ? (/Mobile/.test(ua) ? 'an Android phone' : 'an Android tablet') : /Mac OS X/.test(ua) ? 'a Mac' : /Windows/.test(ua) ? 'a Windows PC' : /CrOS/.test(ua) ? 'a Chromebook' : 'a computer';
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  return { device, os: ios ? 'iOS' : android ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : 'other', tz, hour: now.getHours(), minute: now.getMinutes() };
}
const pad2 = n => String(n).padStart(2, '0');
export const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
// display line: each word in its own mask, the last word in the gradient (the game's headings)
export function heading(text, cls, tag = 'h1') {
  const h = el(tag, cls), words = String(text).split(' ');
  words.forEach((w, i) => {
    const m = el('span', 'w'), wi = el('span', 'wi' + (i === words.length - 1 ? ' gt' : '')); wi.textContent = w; wi.style.setProperty('--i', i);
    m.append(wi); h.append(m); if (i < words.length - 1) h.append(' ');
  });
  return h;
}
export const TINTS = ['rgba(253,144,19,.16)', 'rgba(253,49,85,.14)', 'rgba(228,9,207,.12)', 'rgba(67,21,255,.10)'];
export const tint = s => TINTS[[...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];

// ---------------------------------------------------------------- sound: the game's effects, the same mute choice
export function makeSound(files = {}) {
  const raw = {}, buf = {}, last = {};
  const VOL = { start: .6, tap: .5, tap2: .55, pick: .5, hit: .62, miss: .5, chapter: .42, reveal: .62, reward: .62, think: .45, done: .45, card: .22 };
  let ctx = null, out = null, on = true;
  try { on = localStorage.getItem('nc-sound') !== 'off'; } catch (e) {}
  const decode = k => { const a = raw[k]; if (!a || buf[k]) return; raw[k] = null; ctx.decodeAudioData(a).then(b => { buf[k] = b; }).catch(() => {}); };
  const load = () => { for (const [k, u] of Object.entries(files)) fetch(u).then(r => r.ok ? r.arrayBuffer() : null).then(a => { if (a) { raw[k] = a; if (ctx) decode(k); } }).catch(() => {}); };
  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC || !Object.keys(files).length) return;
    try { ctx = new AC(); out = ctx.createGain(); out.gain.value = on ? 1 : 0; out.connect(ctx.destination); } catch (e) { ctx = null; return; }
    for (const k of Object.keys(raw)) decode(k);
  }
  addEventListener('pointerdown', unlock, { capture: true, passive: true }); addEventListener('keydown', unlock, { capture: true });
  setTimeout(load, 700);
  function play(k, o = {}) {
    if (!on || !ctx || !buf[k]) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime; if (last[k] != null && now - last[k] < .04) return; last[k] = now;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf[k];
    g.gain.value = (VOL[k] ?? .5) * (o.vol ?? 1); src.connect(g); g.connect(out); src.start(now + (o.delay || 0));
  }
  function paint() {
    const b = $('[data-sound]'); if (!b) return;
    b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', on ? 'Sound on. Mute' : 'Muted. Turn sound on'); b.title = on ? 'Mute' : 'Sound on';
    b.classList.toggle('off', !on);
  }
  function set(v) { on = v; try { localStorage.setItem('nc-sound', v ? 'on' : 'off'); } catch (e) {} if (out) out.gain.value = v ? 1 : 0; paint(); }
  function wire() { const b = $('[data-sound]'); if (!b) return; paint(); b.onclick = () => { unlock(); set(!on); if (on) play('tap2'); }; }
  return { play, set, paint, wire, unlock, get on() { return on; } };
}

// ---------------------------------------------------------------- the picture card
// A PNG drawn on a canvas from what is already on this device: the paper and glow, the lockup file as it is, Manrope,
// the one gradient on the emphasis line. spec: { w, h, lockup, chip, kicker, art, big: { n, of, label }, title,
// titleGrad, sub, pill, rowsTitle, rows: [{ art, label, text, right }], note, foot, url }
const GRAD = [[0, '#FD9013'], [.34, '#FD3155'], [.68, '#E409CF'], [1, '#4315FF']];
const INK = '#181818', MUT = '#6b6a70', INK2 = '#3a3a3e';
const loadImg = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const font = (w, px) => `${w} ${px}px Manrope, system-ui, -apple-system, "Segoe UI", sans-serif`;
function track(ctx, em, px) { try { ctx.letterSpacing = (em * px).toFixed(2) + 'px'; } catch (e) {} }
function wrapText(ctx, text, maxW) {
  const words = String(text).trim().split(/\s+/), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (!cur || ctx.measureText(t).width <= maxW) cur = t; else { lines.push(cur); cur = w; } }
  if (cur) lines.push(cur);
  return lines;
}
// the largest size at which the text fits the width in so many lines
function fitText(ctx, text, weight, sizes, maxW, maxLines, em) {
  for (const px of sizes) {
    ctx.font = font(weight, px); track(ctx, em, px);
    const lines = wrapText(ctx, text, maxW);
    if (lines.length <= maxLines && lines.every(l => ctx.measureText(l).width <= maxW)) return { px, lines };
  }
  const px = sizes.at(-1); ctx.font = font(weight, px); track(ctx, em, px);
  let lines = wrapText(ctx, text, maxW).slice(0, maxLines);
  lines = lines.map((l, i) => { let t = l; const over = i === maxLines - 1 && wrapText(ctx, text, maxW).length > maxLines; if (over) t += '…'; while (t.length > 2 && ctx.measureText(t).width > maxW) t = t.slice(0, -2) + '…'; return t; });
  return { px, lines };
}
function grad(ctx, x, w) { const g = ctx.createLinearGradient(x, 0, x + Math.max(1, w), 0); for (const [o, c] of GRAD) g.addColorStop(o, c); return g; }
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else { ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); } ctx.closePath(); }
function glow(ctx, w, h) {
  ctx.fillStyle = '#F6F3F0'; ctx.fillRect(0, 0, w, h);
  const blob = (x, y, r, c) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(246,243,240,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); };
  blob(-.05 * w, -.02 * h, .78 * w, 'rgba(253,144,19,.20)'); blob(1.05 * w, .04 * h, .74 * w, 'rgba(253,49,85,.15)');
  blob(1.02 * w, 1.0 * h, .86 * w, 'rgba(228,9,207,.15)'); blob(-.04 * w, 1.02 * h, .8 * w, 'rgba(67,21,255,.12)');
}
export async function drawCard(spec) {
  const w = spec.w || 1080, h = spec.h || 1920, M = Math.round(w * .089), CW = w - 2 * M;
  try { await Promise.all([document.fonts.load(font(800, 80)), document.fonts.load(font(650, 40))]); } catch (e) {}
  const [lock, art, ...rowArt] = await Promise.all([loadImg(spec.lockup), loadImg(spec.art), ...(spec.rows || []).map(r => loadImg(r.art))]);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'); ctx.textBaseline = 'alphabetic';
  glow(ctx, w, h);
  // top: the lockup as it is, and the collector's chip
  const lh = Math.round(w * .052), top = Math.round(h * .058);
  if (lock) { const lw = lh * (lock.naturalWidth || 1780) / (lock.naturalHeight || 285); ctx.drawImage(lock, M, top, lw, lh); }
  if (spec.chip) {
    ctx.font = font(800, 30); track(ctx, .08, 30); const t = spec.chip.toUpperCase(), tw = ctx.measureText(t).width, cw = tw + 52, ch = 60;
    ctx.fillStyle = INK; rr(ctx, w - M - cw, top + lh / 2 - ch / 2, cw, ch, 30); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(t, w - M - cw + 26, top + lh / 2 + 11);
  }
  // bottom: the dare and where to go
  const footY = h - Math.round(h * .062);
  let footTop = footY;
  if (spec.url) {
    ctx.font = font(800, 38); track(ctx, -.01, 38); const tw = ctx.measureText(spec.url).width, pw = tw + 72, ph = 84;
    ctx.save(); ctx.shadowColor = 'rgba(228,9,207,.35)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18; ctx.fillStyle = grad(ctx, M, pw); rr(ctx, M, footY - ph, pw, ph, 42); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.fillText(spec.url, M + 36, footY - ph / 2 + 13);
    footTop = footY - ph - 30;
  }
  if (spec.foot) { ctx.font = font(800, 54); track(ctx, -.035, 54); ctx.fillStyle = INK; ctx.fillText(spec.foot, M, footTop); footTop -= 76; }
  if (spec.note) { ctx.font = font(650, 30); track(ctx, 0, 30); ctx.fillStyle = MUT; ctx.fillText(spec.note, M, footTop + 6); footTop -= 50; }
  // the middle: blocks measured first, then centred between the top and the bottom; when they don't fit (a long name),
  // the picture and the display line step down until they do
  const build = k => {
  const blocks = [];
  if (spec.kicker) blocks.push({ h: 34, gap: 30, draw: y => { ctx.font = font(800, 32); track(ctx, .12, 32); ctx.fillStyle = MUT; ctx.fillText(spec.kicker.toUpperCase(), M, y + 30); } });
  if (art) { const s = Math.round(Math.min(CW * .46, h * .2) * k); blocks.push({ h: s, gap: 44, draw: y => { ctx.save(); ctx.shadowColor = 'rgba(60,6,60,.26)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 34; ctx.drawImage(art, M - s * .04, y, s, s); ctx.restore(); } }); }
  if (spec.big) {
    const px = Math.round(w * .3 * k);
    blocks.push({ h: px * .8, gap: 26, draw: y => {
      ctx.font = font(800, px); track(ctx, -.06, px); const nw = ctx.measureText(spec.big.n).width;
      ctx.fillStyle = grad(ctx, M, nw); ctx.fillText(spec.big.n, M - px * .02, y + px * .76);
      if (spec.big.of) { ctx.font = font(800, 84); track(ctx, -.04, 84); ctx.fillStyle = INK; ctx.fillText(spec.big.of, M + nw + 26, y + px * .76); }
    } });
    if (spec.big.label) { ctx.font = font(700, 42); track(ctx, -.01, 42); const ls = wrapText(ctx, spec.big.label, CW); blocks.push({ h: ls.length * 54, gap: 64, draw: y => { ctx.font = font(700, 42); track(ctx, -.01, 42); ctx.fillStyle = INK2; ls.forEach((l, i) => ctx.fillText(l, M, y + 42 + i * 54)); } }); }
  }
  if (spec.title) {
    const all = (spec.titleSizes || [150, 132, 116, 100, 88, 76, 64]).map(v => Math.round(v * w / 1080)), sizes = all.filter(px => px <= all[0] * k); if (!sizes.length) sizes.push(all.at(-1));
    const f = fitText(ctx, spec.title, 800, sizes, CW, spec.titleLines || 3, -.045), lh2 = f.px * 1.02;
    blocks.push({ h: f.lines.length * lh2, gap: 30, draw: y => {
      ctx.font = font(800, f.px); track(ctx, -.045, f.px);
      f.lines.forEach((l, i) => { ctx.fillStyle = spec.titleGrad ? grad(ctx, M, ctx.measureText(l).width) : INK; ctx.fillText(l, M, y + f.px * .86 + i * lh2); });
    } });
  }
  if (spec.sub) { ctx.font = font(650, 44); track(ctx, -.01, 44); const ls = wrapText(ctx, spec.sub, CW).slice(0, 4); blocks.push({ h: ls.length * 58, gap: 44, draw: y => { ctx.font = font(650, 44); track(ctx, -.01, 44); ctx.fillStyle = INK2; ls.forEach((l, i) => ctx.fillText(l, M, y + 44 + i * 58)); } }); }
  if (spec.pill) {
    blocks.push({ h: 76, gap: 44, draw: y => {
      ctx.font = font(800, 30); track(ctx, .08, 30); const t = spec.pill.toUpperCase(), tw = ctx.measureText(t).width, pw = tw + 84;
      ctx.fillStyle = grad(ctx, M, pw); rr(ctx, M, y, pw, 76, 38); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(M + 34, y + 38, 8, 0, 7); ctx.fill(); ctx.fillText(t, M + 56, y + 49);
    } });
  }
  if (spec.rows?.length && spec.rowsTitle) blocks.push({ h: 30, gap: 22, draw: y => { ctx.font = font(800, 28); track(ctx, .12, 28); ctx.fillStyle = MUT; ctx.fillText(spec.rowsTitle.toUpperCase(), M, y + 26); } });
  if (spec.rows?.length) {
    const rh = Math.max(112, Math.round((spec.rowH || 150) * Math.min(1, k + .1))), pad = 26, ph = spec.rows.length * rh + 2 * pad;
    blocks.push({ h: ph, gap: 40, draw: y => {
      ctx.save(); ctx.shadowColor = 'rgba(70,8,60,.20)'; ctx.shadowBlur = 80; ctx.shadowOffsetY = 36; ctx.fillStyle = 'rgba(255,255,255,.80)'; rr(ctx, M, y, CW, ph, 48); ctx.fill(); ctx.restore();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.95)'; rr(ctx, M, y, CW, ph, 48); ctx.stroke();
      spec.rows.forEach((r, i) => {
        const ry = y + pad + i * rh, im = rowArt[i], is = rh - 46, x0 = M + 34;
        if (i) { ctx.fillStyle = 'rgba(24,24,24,.07)'; ctx.fillRect(x0, ry, CW - 68, 2); }
        if (im) ctx.drawImage(im, x0, ry + 23, is, is);
        const tx = x0 + (im ? is + 28 : 0); let rw = 0;
        if (r.right) { ctx.font = font(800, 50); track(ctx, -.04, 50); rw = ctx.measureText(r.right).width; ctx.fillStyle = i ? INK : grad(ctx, M + CW - 34 - rw, rw); ctx.fillText(r.right, M + CW - 34 - rw, ry + rh / 2 + 18); rw += 30; }
        const tw = M + CW - 34 - rw - tx;
        if (r.label) { ctx.font = font(800, 24); track(ctx, .12, 24); ctx.fillStyle = MUT; ctx.fillText(r.label.toUpperCase(), tx, ry + rh / 2 - 22); }
        const f = fitText(ctx, r.text || '', 800, [46, 40, 34], tw, 1, -.03); ctx.fillStyle = INK; ctx.fillText(f.lines[0] || '', tx, ry + rh / 2 + (r.label ? 34 : 16));
      });
    } });
  }
    return blocks;
  };
  const y0 = top + lh + Math.round(h * .045), y1 = footTop - Math.round(h * .035);
  let blocks = [], total = 0;
  for (const k of [1, .86, .74, .62, .52]) {
    blocks = build(k); total = blocks.reduce((a, b, i) => a + b.h + (i < blocks.length - 1 ? b.gap : 0), 0);
    if (total <= y1 - y0) break;
  }
  let y = Math.max(y0, y0 + (y1 - y0 - total) * (spec.align ?? .42));
  for (const b of blocks) { b.draw(y); y += b.h + b.gap; }
  return new Promise(res => cv.toBlob(b => res(b), 'image/png'));
}

// ---------------------------------------------------------------- the share sheet: the picture, then share, save, copy
export async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } }
export function openSheet({ title = 'Share your card', make, name = 'neocast.png', text = '', url = '', note = '', onDone: done }) {
  const back = document.activeElement, card = name.replace(/\.png$/, '');
  const onDone = how => { count('card_share', { card, how }); done?.(how); };
  count('card_open', { card });
  const wrap = el('div', 'nc-sheet'); wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', title); wrap.dataset.sheet = '';
  const panel = el('div', 'nc-sheet-in');
  const x = el('button', 'nc-sheet-x'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const pv = el('div', 'nc-sheet-pv'); pv.append(el('span', 'nc-spin'));
  const side = el('div', 'nc-sheet-side'), act = el('div', 'nc-sheet-act'), fine = el('p', 'pl-fine', note);
  side.append(el('h3', null, title), act, fine); panel.append(x, pv, side); wrap.append(panel); document.body.append(wrap);
  let blobUrl = '';
  const close = () => { wrap.remove(); removeEventListener('keydown', onKey, true); if (blobUrl) setTimeout(() => URL.revokeObjectURL(blobUrl), 1500); back?.focus?.({ preventScroll: true }); };
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  addEventListener('keydown', onKey, true);
  x.onclick = close; wrap.addEventListener('pointerdown', e => { if (e.target === wrap) close(); });
  const say = (b, t) => { const l = b.querySelector('span') || b, was = l.textContent; l.textContent = t; setTimeout(() => { l.textContent = was; }, 2200); };
  const btn = (cls, label) => { const b = el('button', cls); b.type = 'button'; b.append(el('span', null, label)); act.append(b); return b; };
  const full = [text, url].filter(Boolean).join(' ');
  Promise.resolve().then(make).then(blob => {
    if (!blob || !wrap.isConnected) return;
    const file = new File([blob], name, { type: 'image/png' });
    blobUrl = URL.createObjectURL(blob);
    const img = new Image(); img.alt = 'Your card'; img.src = blobUrl; pv.replaceChildren(img);
    let can = false; try { can = !!navigator.canShare && navigator.canShare({ files: [file] }); } catch (e) {}
    if (can) {
      const sh = btn('btn pri', 'Share'); sh.dataset.sheetShare = '';
      sh.onclick = async () => { try { await navigator.share({ files: [file], text: full }); onDone('share'); } catch (e) { if (e?.name !== 'AbortError') say(sh, 'Couldn’t share'); } };
    }
    const sv = btn(can ? 'btn' : 'btn pri', 'Save image'); sv.dataset.sheetSave = '';
    sv.onclick = () => { const a = document.createElement('a'); a.href = blobUrl; a.download = name; document.body.append(a); a.click(); a.remove(); say(sv, 'Saved'); onDone('save'); };
    if (url) { const cp = btn('btn', 'Copy link'); cp.dataset.sheetCopy = ''; cp.onclick = async () => { if (await copyText(url)) { say(cp, 'Link copied'); onDone('copy'); } else fine.textContent = url; }; }
    (act.querySelector('button') || x).focus({ preventScroll: true });
  }).catch(() => { pv.replaceChildren(el('p', 'pl-fine', 'The picture couldn’t be drawn here.')); if (url) { const cp = btn('btn pri', 'Copy link'); cp.onclick = async () => { if (await copyText(url)) say(cp, 'Link copied'); else fine.textContent = url; }; } });
  return { close };
}
