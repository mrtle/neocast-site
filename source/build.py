"""Build index.html from source/index.src.html.

Run from anywhere:  python3 source/build.py
- writes the map data (the categories, their glyphs, the apps with atlas cells and sphere colours) and the
  screen-reader list of apps from source/apps.json
- versions site.css, site.js, cursor.js and map3d.js by content hash (GitHub Pages caches for about 10 minutes)
- updates the stylesheet and cursor versions in 404.html
"""
import os
import re, json, html, pathlib, hashlib

S = pathlib.Path(__file__).resolve().parent
R = S.parent
data = json.loads((S / 'apps.json').read_text())
cats = data['cats']
apps = data['apps']
grid = data.get('grid') or {'cols': 8, 'cell': 256, 'gut': 6, 'size': 2048}   # app atlas layout
n_atl = max(a['cell'] for a in apps) // (grid['cols'] ** 2) + 1
def ver(path): return path + '?v=' + hashlib.sha256((R / path).read_bytes()).hexdigest()[:8]

# Counting (Dec 9 2026). The pages name their moments (count('rewind_finish') and so on, assets/play/kit.mjs; the
# reading pages' buttons carry data-umami-event). None of it does or sends anything until a cookieless analytics
# script is on the page. To turn counting on, paste that service's one script tag here (Umami, Plausible or
# GoatCounter all work with the calls as written) and rebuild; every page gets it before </head>.
# Before turning it on, read the pages' own promises ("Nothing else leaves this device", "It stays on this device"):
# a counter sends the name of a moment, never an answer, and the pages should say so once it does.
ANALYTICS = ''
# Founding members (Dec 9 2026, drafted from the research; Martin has not set these in his own words). Paid plans are
# not open and nothing is charged: an account made by the date keeps the founding price when they open. The game's
# Save screen and /play/founding/ both read these.
# 'until' is the end of that day in Pacific time; after it the Save screen drops its line and the page says the window closed.
FOUNDING = {'price': 39, 'plus': 59, 'together': 99, 'by': 'January 31, 2027', 'by_short': 'January 31', 'until': '2027-02-01T08:00:00Z'}
def counted(t): return t.replace('</head>', ANALYTICS + '\n</head>', 1) if ANALYTICS else t
mapdata = {
    'cats': [{'k': c['k'], 'name': c['name'], 'g': c.get('g', i)} for i, c in enumerate(cats)],
    'apps': [{'k': a['key'], 'cat': a['cat'], 'cell': a['cell'], 'color': a.get('color', '#ffffff')} for a in apps],
    # versioned by content: the atlas files keep their names between versions, and a cached old atlas scrambles the icons
    'atlases': data.get('atlases') or [ver(f'assets/img/apps/atlas-{i}.webp') for i in range(n_atl)],
    'atlasesSm': data.get('atlasesSm') or [ver(f'assets/img/apps/atlas-{i}-sm.webp') for i in range(n_atl)],
    'glyphs': ver('assets/img/apps/glyphs.webp'),
    'poster': ver('assets/img/map-poster.webp'),
    'grid': grid,
    # after Get A Headstart: the 600-app picker (v7's icons) and every way in per app (source/data/connect.py)
    'connect': ver('assets/connect.json'),
    'atlases600': [ver(f'assets/img/apps600/atlas-{i}.webp') for i in range(5)],
}
lists = '\n      '.join(
    f'<h3>{html.escape(c["name"])}</h3><ul>' + ''.join(f'<li>{html.escape(a["name"])}</li>' for a in apps if a['cat'] == c['k']) + '</ul>'
    for c in cats)

src = (S / 'index.src.html').read_text()
assert '<!--MAP_DATA-->' in src and '<!--APP_LIST-->' in src
out = src.replace('<!--MAP_DATA-->', json.dumps(mapdata, separators=(',', ':')).replace('</', '<\\/')).replace('<!--APP_LIST-->', lists)
out = out.replace('src="assets/img/map-poster.webp"', 'src="' + mapdata['poster'] + '"')
v = {n: hashlib.sha256((R / 'assets' / n).read_bytes()).hexdigest()[:8] for n in ('site.css', 'site.js', 'cursor.js', 'headstart.js', 'map3d.js')}
for n, h in v.items():
    assert f'assets/{n}"' in out, n
    out = out.replace(f'assets/{n}"', f'assets/{n}?v={h}"')
(R / 'index.html').write_text(counted(out))
p404 = R / '404.html'
t404 = p404.read_text()
for n in ('site.css', 'cursor.js'):
    assert f'/assets/{n}' in t404, n
    t404 = re.sub(r'/assets/' + re.escape(n) + r'(\?v=[0-9a-f]+)?"', f'/assets/{n}?v={v[n]}"', t404)
p404.write_text(t404)
print('built index.html', len(out), 'bytes', len(cats), 'categories', len(apps), 'apps', n_atl, 'atlases', v)

# ---------- /play: Start from scratch (Oct 29 2026) ----------
SESH = 'https://sesh-production-6061.up.railway.app'
def h8(path): return hashlib.sha256((R / path).read_bytes()).hexdigest()[:8]
eng = h8('assets/play/engine.mjs')
kit = h8('assets/play/kit.mjs')   # Dec 9 2026: the share cards and helpers the game shares with the two short pages
for _n in ('play.js', 'rewind.js', 'daily.js', 'call.js'):
    _f = R / 'assets/play' / _n
    _t = re.sub(r"from './engine\.mjs(\?v=[0-9a-f]+)?'", f"from './engine.mjs?v={eng}'", _f.read_text())
    _t = re.sub(r"from './kit\.mjs(\?v=[0-9a-f]+)?'", f"from './kit.mjs?v={kit}'", _t)
    _f.write_text(_t)
playdata = {
    'bank': '/' + ver('assets/play/bank.json'), 'base': '/assets/play/', 'sesh': SESH,
    'mod': '/' + ver('assets/map3d.js'), 'glyphs': '/' + mapdata['glyphs'], 'poster': '/' + mapdata['poster'],
    'apps600': ['/' + u for u in mapdata['atlases600']], 'lockup': '/assets/brand/neocast-lockup-black.svg',
    'cats': [{'k': c['k'], 'name': c['name'], 'g': c.get('g', i)} for i, c in enumerate(cats)],
    'looks': '/' + ver('assets/play/looks.mjs'), 'live': 'https://neocast.live',
    # sound effects (Epidemic Sound, Martin, Nov 5 2026): one short file per moment, named for it, versioned by content
    'sfx': {f.stem: '/' + ver('assets/play/sfx/' + f.name) for f in sorted((R / 'assets/play/sfx').glob('*.mp3'))},
    # the account accepts wish answers, blockers and fact labels (Vedant's main 12e87bc/c9c0143, live Oct 29 2026)
    'v2': os.environ.get('PLAY_V2', '1') == '1',
    'founding': {'by': FOUNDING['by_short'], 'until': FOUNDING['until']},
}
psrc = (S / 'play.src.html').read_text()
assert '<!--PLAY_DATA-->' in psrc
pout = psrc.replace('<!--PLAY_DATA-->', json.dumps(playdata, separators=(',', ':')).replace('</', '<\\/')).replace('<!--SESH-->', SESH)
for n in ('site.css', 'play/play.css', 'play/play.js'):
    assert f'/assets/{n}"' in pout, n
    pout = pout.replace(f'/assets/{n}"', f'/assets/{n}?v={h8("assets/" + n)}"')
(R / 'play').mkdir(exist_ok=True)
(R / 'play' / 'index.html').write_text(counted(pout))
print('built play/index.html', len(pout), 'bytes')

# image credits for the game: the artwork's sources and the Fluent emoji licence
import html as _h
bankj = json.loads((R / 'assets/play/bank.json').read_text())
rows = ''.join(f'<li><a href="{_h.escape(c.get("source") or "")}">{_h.escape(c.get("title") or c["id"])}</a> via {_h.escape(c.get("provider") or "")}. {_h.escape(c.get("license") or "")}</li>' for c in bankj.get('credits', []))
cred = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Image credits | Neocast</title><meta name="robots" content="noindex">
<link rel="stylesheet" href="/assets/site.css?v={h8('assets/site.css')}"><style>main{{max-width:760px;margin:0 auto;padding:110px 24px 80px}}h1{{font-size:44px;letter-spacing:-.04em;margin:0 0 18px}}li{{margin:6px 0;font-size:15px}}a{{color:inherit}}p{{color:var(--ink-2)}}</style></head>
<body><main><h1>Image credits.</h1><p>Food, places, activities, objects and the people drawn as emoji are <a href="https://github.com/microsoft/fluentui-emoji">Microsoft Fluent Emoji</a> (MIT License, Copyright (c) Microsoft Corporation). App icons are the apps’ official App Store artwork and belong to their owners; Neocast isn’t affiliated with them. Photos of people and titles:</p><ul>{rows}</ul><p><a href="/play/">Back to the game</a></p></main></body></html>"""
(R / 'play' / 'credits.html').write_text(cred)
print('built play/credits.html', len(bankj.get('credits', [])), 'credits')

# ---------- the two short pages (Dec 9 2026): Your 2026, rewound and the daily call ----------
# Both live under /play/ so neocast.live serves them as it serves the game (deploy/Caddyfile), with short addresses
# (/rewind/, /daily/) that forward to them. Everything they do happens in the browser.
SOLO_SFX = ('start', 'tap', 'tap2', 'pick', 'hit', 'miss', 'reveal', 'done')
solodata = {
    'base': '/assets/play/', 'lockup': '/assets/brand/neocast-lockup-black.svg', 'bank': playdata['bank'],
    'engine': '/' + ver('assets/play/engine.mjs'), 'apps600': playdata['apps600'],
    'sfx': {k: v for k, v in playdata['sfx'].items() if k in SOLO_SFX},
}
SOLO = {
    'rewind': {
        'TITLE': 'Your 2026, rewound | Neocast',
        'DESC': 'Ten questions about your year. Three cards to keep. Neocast calls some of your answers before you give them. Nothing to connect.',
        'OG_TITLE': 'Your 2026, rewound.', 'OG_DESC': 'Ten questions. Three cards to keep. Made from your answers, nothing else.',
        'OG_IMG': 'https://neocast.us/assets/img/og-rewind.png', 'SCRIPT': 'rewind.js',
        'NAV': '<a class="signin so-nav" href="/play/daily/">Today’s call</a><a class="btn sm" href="/play/">Map your life</a>',
        'HUD': '<span class="so-prog" data-prog role="img" aria-label="Question 1 of 10"></span>',
    },
    'daily': {
        'TITLE': 'Today’s call | Neocast',
        'DESC': 'One question a day. Neocast seals its call before you answer. Keep a streak, keep score, see if it can guess you.',
        'OG_TITLE': 'Can it guess you today?', 'OG_DESC': 'One question a day. The call is sealed before you answer.',
        'OG_IMG': 'https://neocast.us/assets/img/og.png', 'SCRIPT': 'daily.js',
        'NAV': '<a class="signin so-nav" href="/play/rewind/">Your 2026, rewound</a><a class="btn sm" href="/play/">Map your life</a>',
        'HUD': '<span class="so-chip" data-streak hidden></span>',
    },
}
ssrc = (S / 'solo.src.html').read_text()
for name, f in SOLO.items():
    out2 = ssrc
    canon = f'https://neocast.us/play/{name}/'
    for k, val in {**f, 'CANON': canon, 'SCRIPT': '/' + ver('assets/play/' + f['SCRIPT']), 'SOLO_DATA': json.dumps(solodata, separators=(',', ':')).replace('</', '<\\/')}.items():
        assert f'<!--{k}-->' in out2, k
        out2 = out2.replace(f'<!--{k}-->', val if k in ('NAV', 'HUD', 'SOLO_DATA', 'SCRIPT', 'CANON', 'OG_IMG') else html.escape(val, quote=True))
    for n in ('site.css', 'play/play.css', 'play/solo.css'):
        assert f'/assets/{n}"' in out2, n
        out2 = out2.replace(f'/assets/{n}"', f'/assets/{n}?v={h8("assets/" + n)}"')
    (R / 'play' / name).mkdir(parents=True, exist_ok=True)
    (R / 'play' / name / 'index.html').write_text(counted(out2))
    # the short address: a page that forwards, with the same preview for links people share
    stub = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(f['TITLE'])}</title>
<link rel="canonical" href="{canon}"><meta property="og:site_name" content="Neocast"><meta property="og:title" content="{html.escape(f['OG_TITLE'], quote=True)}"><meta property="og:description" content="{html.escape(f['OG_DESC'], quote=True)}"><meta property="og:url" content="{canon}"><meta property="og:image" content="{f['OG_IMG']}"><meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=/play/{name}/"><script>location.replace('/play/{name}/' + location.search + location.hash)</script></head>
<body><p><a href="/play/{name}/">{html.escape(f['OG_TITLE'])}</a></p></body></html>
"""
    (R / name).mkdir(exist_ok=True)
    (R / name / 'index.html').write_text(stub)
    print('built', f'play/{name}/index.html', len(out2), 'bytes, and', f'{name}/index.html')
# ---------- Call it (Dec 10 2026): a preview at /play/call/, not linked from anywhere, not in the sitemap ----------
# Seven calls on a made-up stranger (or a friend whose picks came inside a link), with Neocast calling them too.
# The page, its script and styles, the people and the extra this-or-thats (assets/play/call.json) and the people's
# pictures (assets/play/p, Fluent emoji). Everything happens in the browser.
CALL_SFX = ('start', 'tap', 'tap2', 'pick', 'hit', 'miss', 'reveal', 'reward', 'done')
calldata = {
    'base': '/assets/play/', 'bank': playdata['bank'], 'content': '/' + ver('assets/play/call.json'), 'apps600': playdata['apps600'],
    'sfx': {k: v for k, v in playdata['sfx'].items() if k in CALL_SFX},
}
csrc = (S / 'call.src.html').read_text()
# what the script will ask for, asked for with the page: its two modules, the card bank and the people
callpre = ''.join(f'<link rel="modulepreload" href="/assets/play/{n}.mjs?v={v}">\n' for n, v in (('kit', kit), ('engine', eng))) \
    + ''.join(f'<link rel="preload" as="fetch" crossorigin href="{u}">\n' for u in (calldata['bank'], calldata['content']))
for k, val in {'CALL_DATA': json.dumps(calldata, separators=(',', ':')).replace('</', '<\\/'), 'SCRIPT': '/' + ver('assets/play/call.js'), 'PRELOAD': callpre.rstrip()}.items():
    assert f'<!--{k}-->' in csrc, k
    csrc = csrc.replace(f'<!--{k}-->', val)
for n in ('site.css', 'play/play.css', 'play/solo.css', 'play/call.css'):
    assert f'/assets/{n}"' in csrc, n
    csrc = csrc.replace(f'/assets/{n}"', f'/assets/{n}?v={h8("assets/" + n)}"')
(R / 'play' / 'call').mkdir(parents=True, exist_ok=True)
(R / 'play' / 'call' / 'index.html').write_text(counted(csrc))
print('built play/call/index.html', len(csrc), 'bytes')
# ---------- the reading pages (Dec 9 2026): a page per app, the game's types, founding members ----------
exec(compile((S / 'pages.py').read_text(), str(S / 'pages.py'), 'exec'))
(R / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + ''.join(f'  <url><loc>https://neocast.us{u}</loc></url>\n' for u in ['/', '/play/rewind/', '/play/daily/'] + SITEMAP) + '</urlset>\n')
(R / 'robots.txt').write_text('User-agent: *\nAllow: /\n\nSitemap: https://neocast.us/sitemap.xml\n')
