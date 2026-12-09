# The reading pages (Dec 9 2026), run from build.py with its names (R, S, ver, h8, html, json, ANALYTICS):
#   /play/connect/            every app Neocast offers, and what is left out on purpose
#   /play/connect/<app>/      how to bring one app into your AI: the ways in, what each reads, what it leaves out
#   /play/types/, /<type>/    the game's types, from the bank
#   /play/founding/           founding members: the planned prices and how a free account holds the founding one
# The app pages come from source/data/connect-pages.json, a snapshot of the backend's sync catalog made by
# source/data/make_connect_pages.py: nothing on them is written here except the frame around the catalog's lines.
# They live under /play/ because neocast.live serves only /, /play* and /assets/* from this repo (deploy/Caddyfile).
import datetime, urllib.parse

esc = lambda t: html.escape(str(t), quote=True)
ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>'
GO = '<svg class="arw" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/></svg>'
SIGNUP = 'https://app.neocast.live/signup'
HEADSTART = 'https://neocast.live/start?path=headstart'
_css = {n: h8('assets/' + n) for n in ('site.css', 'play/pages.css')}
_bank = json.loads((R / 'assets/play/bank.json').read_text())
_G = _bank['appGrid']; _per = _G['cols'] ** 2; _inner = _G['cell'] - 2 * _G['gut']; _span = _G['size'] - _inner
_atlas = ['/' + ver(f'assets/img/apps600/atlas-{i}.webp') for i in range(5)]
SITEMAP = []

def icon(cell, cls=''):
    if cell is None: return ''
    c = cell % _per
    x, y = ((c % _G['cols']) * _G['cell'] + _G['gut']) / _span * 100, ((c // _G['cols']) * _G['cell'] + _G['gut']) / _span * 100
    return f'<span class="dc-ic {cls} a{cell // _per}" style="background-position:{x:.3f}% {y:.3f}%" aria-hidden="true"></span>'

def page(path, title, desc, body, og_title, cells=(), og_img='https://neocast.us/assets/img/og.png', index=True, wide=False):
    canon = 'https://neocast.us/' + path
    used = sorted({c // _per for c in cells if c is not None})
    sprite = ('<style>.dc-ic{background-size:%.4f%%}%s</style>\n' % (_G['size'] / _inner * 100, ''.join(f'.dc-ic.a{i}{{background-image:url({_atlas[i]})}}' for i in used))) if used else ''
    doc = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{canon}">
<meta property="og:site_name" content="Neocast">
<meta property="og:title" content="{esc(og_title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{canon}">
<meta property="og:image" content="{og_img}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F6F3F0">
<link rel="icon" href="/favicon-64.png" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/manrope-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v={_css['site.css']}">
<link rel="stylesheet" href="/assets/play/pages.css?v={_css['play/pages.css']}">
{sprite}{ANALYTICS}</head>
<body class="doc">
<header class="bar solid" data-bar>
  <a class="brand" href="/" aria-label="Neocast home"><img src="/assets/brand/neocast-lockup-black.svg" alt="Neocast" width="1780" height="285"></a>
  <div class="bar-r"><a class="signin" href="/play/connect/">Your apps</a><a class="btn pri sm" href="/play/">Play the game</a></div>
</header>
<main class="dc{' wide' if wide else ''}">
{body}
</main>
<footer class="dc-foot">
  <nav aria-label="More from Neocast"><a href="/play/">The game</a><a href="/play/rewind/">Your 2026, rewound</a><a href="/play/daily/">Today’s call</a><a href="/play/connect/">Your apps</a><a href="/play/types/">Types</a><a href="/play/founding/">Founding members</a></nav>
  <p>© 2026 Neocast. Los Angeles.</p>
</footer>
</body>
</html>
'''
    out = R / path / 'index.html'; out.parent.mkdir(parents=True, exist_ok=True); out.write_text(doc)
    if index: SITEMAP.append('/' + path)
    return len(doc)

def stub(short, path, title, desc, og_img='https://neocast.us/assets/img/og.png'):
    canon = 'https://neocast.us/' + path
    (R / short).mkdir(exist_ok=True)
    (R / short / 'index.html').write_text(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{esc(title)}</title>
<link rel="canonical" href="{canon}"><meta property="og:site_name" content="Neocast"><meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}"><meta property="og:url" content="{canon}"><meta property="og:image" content="{og_img}"><meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=/{path}"><script>location.replace('/{path}' + location.search + location.hash)</script></head>
<body><p><a href="/{path}">{esc(title)}</a></p></body></html>
''')

# ---------------------------------------------------------------- a page per app
CP = json.loads((S / 'data/connect-pages.json').read_text())
for _a in CP['apps']: _a['name'] = _a['name'].replace("'", '’')   # McDonald’s, Macy’s: the names keep their spelling, with the site's apostrophe
_key = lambda n: n.lower().replace('’', '')   # the find box matches with or without the apostrophe
CATS = {c['key']: c['name'] for c in CP['cats']}
KIND = CP['kinds']
updated = datetime.date.fromisoformat(CP['checked']).strftime('%B %Y')
# "Checked" goes only on a way in the catalog dates as verified (129 of 597 on Dec 9); the rest are the catalog's own
# steps, shown without the word
when = lambda d: datetime.date.fromisoformat(d).strftime('%B %Y')
by_cat = {}
for a in CP['apps']: by_cat.setdefault(a['cat'], []).append(a)
HOW = '''<h2>How it works.</h2>
<ol class="dc-steps">
  <li class="glass"><b>Add Neocast to your AI.</b><span>It connects to ChatGPT and Claude.</span></li>
  <li class="glass"><b>Follow a way in.</b><span>Your AI reads only what you give it.</span></li>
  <li class="glass"><b>Approve what it found.</b><span>Nothing is saved to your map until you say so.</span></li>
</ol>
<div class="dc-cta"><a class="btn pri xl" href="%s" data-umami-event="headstart_click">Add Neocast to your AI%s</a><a class="btn" href="/play/">Or play the game first</a></div>''' % (HEADSTART, GO)

# an app that left the catalog loses its page (a folder here only ever holds its index.html)
_ids = {a['id'] for a in CP['apps']}
for _d in sorted((R / 'play/connect').glob('*/')):
    if _d.name not in _ids and [f.name for f in _d.iterdir()] == ['index.html']: (_d / 'index.html').unlink(); _d.rmdir(); print('removed', _d.name)
n_app = 0
for a in CP['apps']:
    name, cat = a['name'], CATS[a['cat']]
    cards = []
    for r in a['routes']:
        chips = f'<span class="dc-chip k">{esc(KIND[r["kind"]])}</span>' + (f'<span class="dc-chip">{esc(r["wait"])}</span>' if r['wait'] else '') \
            + (f'<span class="dc-chip ok">Checked {when(r["checked"])}</span>' if r['checked'] else '')
        rs = ''
        if r['reads'] or r['skip']:
            rs = '<dl class="dc-rs">' + (f'<div><dt>Reads</dt><dd>{esc(r["reads"])}</dd></div>' if r['reads'] else '') + (f'<div><dt>Leaves out</dt><dd>{esc(r["skip"])}</dd></div>' if r['skip'] else '') + '</dl>'
        link = ''
        if r['url']:
            host = urllib.parse.urlparse(r['url']).netloc.removeprefix('www.')
            link = f'<a class="dc-link" href="{esc(r["url"])}" rel="nofollow noopener" target="_blank">Open it on {esc(host)}{ARROW}</a>'
        cards.append(f'<article class="dc-card glass"><div class="dc-top"><h3>{esc(r["label"])}</h3><div class="dc-chips">{chips}</div></div><p>{esc(r["steps"])}</p>{rs}{link}</article>')
    sibs = [b for b in by_cat[a['cat']] if b['id'] != a['id']][:14]
    more = (f'<h2>More in {esc(cat)}.</h2><div class="dc-more">' + ''.join(f'<a href="/play/connect/{b["id"]}/">{esc(b["name"])}</a>' for b in sibs) + '<a href="/play/connect/">Every app</a></div>') if sibs else '<div class="dc-more" style="margin-top:44px"><a href="/play/connect/">Every app</a></div>'
    ways = sorted({KIND[r['kind']].lower() for r in a['routes']})
    body = f'''<nav class="dc-crumb" aria-label="Breadcrumb"><a href="/play/connect/">Your apps</a><i>/</i><span>{esc(cat)}</span></nav>
<header class="dc-head{'' if a['cell'] is not None else ' plain'}">{icon(a['cell'])}<div><h1>Bring {esc(name)} into <span class="gt">your AI.</span></h1></div></header>
<p class="dc-lead"><span class="dc-k">What it learns</span>{esc(a['learns'])}</p>
<h2>{'The way in.' if len(cards) == 1 else 'Ways in, best first.'}</h2>
<div class="dc-grid">{''.join(cards)}</div>
{HOW}
{more}
<p class="dc-fine">{esc(name)} belongs to its owner; Neocast isn’t affiliated with it. Apps change their menus, so a step may have moved.</p>'''
    desc = f"How to bring {name} into ChatGPT or Claude with Neocast: {', '.join(ways)}. {a['learns']}"
    page(f'play/connect/{a["id"]}/', f'Bring {name} into your AI | Neocast', desc[:300], body, f'Bring {name} into your AI.', cells=[a['cell']])
    n_app += 1

# the index: every app by part of life, a box to find one, and what is left out on purpose
secs = []
for c in CP['cats']:
    tiles = ''.join(f'<a class="dc-tile{"" if b["cell"] is not None else " noic"}" href="/play/connect/{b["id"]}/" data-n="{esc(_key(b["name"]))}">{icon(b["cell"], "sm")}<span>{esc(b["name"])}</span></a>' for b in by_cat[c['key']])
    secs.append(f'<section class="dc-cat"><h2>{esc(c["name"])}</h2><div class="dc-tiles">{tiles}</div></section>')
out_list = ''.join(f'<li>{esc(x)}</li>' for x in CP['left_out'])
body = f'''<header class="dc-head plain"><div><p class="dc-eyebrow g">Your apps</p><h1>Bring your apps into <span class="gt">your AI.</span></h1></div></header>
<p class="dc-lead">Pick an app to see how. Every way in is one you do yourself: a download, a few screenshots, or a link you share.</p>
<input class="dc-find" type="search" placeholder="Find an app" aria-label="Find an app" autocomplete="off" data-find>
<p class="dc-none" data-none hidden>Not here yet. Your AI can still learn it from what you tell it.</p>
{''.join(secs)}
<h2>Left out on purpose.</h2>
<ul class="dc-out">{out_list}</ul>
{HOW}
<p class="dc-fine">This list was last updated in {updated}. Apps belong to their owners; Neocast isn’t affiliated with them.</p>
<script>(function(){{var i=document.querySelector('[data-find]'),t=[].slice.call(document.querySelectorAll('.dc-tile')),c=[].slice.call(document.querySelectorAll('.dc-cat')),n=document.querySelector('[data-none]');i.addEventListener('input',function(){{var q=i.value.trim().toLowerCase().replace(/['’]/g,''),any=0;t.forEach(function(e){{var on=!q||e.getAttribute('data-n').indexOf(q)>=0;e.hidden=!on;if(on)any++}});c.forEach(function(s){{s.hidden=!s.querySelector('.dc-tile:not([hidden])')}});n.hidden=!!any}})}})()</script>'''
page('play/connect/', 'Bring your apps into your AI | Neocast', 'How to bring the apps you use into ChatGPT or Claude with Neocast: a download, a few screenshots or a link you share. What each way reads, and what it leaves out.',
     body, 'Bring your apps into your AI.', cells=[b['cell'] for b in CP['apps']], wide=True)
stub('connect', 'play/connect/', 'Bring your apps into your AI | Neocast', 'A download, a few screenshots or a link you share. What each way reads, and what it leaves out.')

# ---------------------------------------------------------------- the game's types
TR = {t['k']: t for t in _bank['traits']}; AR = {x['k']: x for x in _bank['areas']}
def type_bits(t):
    traits = [TR[k]['hi'] if w > 0 else TR[k]['lo'] for k, w in sorted(t['t'].items(), key=lambda kv: -abs(kv[1])) if k in TR]
    areas = [AR[k] for k, w in sorted(t['a'].items(), key=lambda kv: -kv[1]) if k in AR]
    return traits, areas
for t in _bank['archetypes']:
    traits, areas = type_bits(t)
    chips = ''.join(f'<span class="dc-chip">{esc(x)}</span>' for x in traits)
    ar = ''.join(f'<span class="dc-area"><img src="/assets/play/{esc(x["img"])}.webp" alt="" width="32" height="32" loading="lazy">{esc(x["name"])}</span>' for x in areas)
    others = ''.join(f'<a href="/play/types/{o["k"]}/">{esc(o["name"])}</a>' for o in _bank['archetypes'] if o['k'] != t['k'])
    body = f'''<nav class="dc-crumb" aria-label="Breadcrumb"><a href="/play/types/">Types</a></nav>
<header class="dc-head plain"><div><p class="dc-eyebrow g">A type from the Neocast game</p><h1>{esc(t['name'])}.</h1></div></header>
<p class="dc-lead">{esc(t['line'])}</p>
<h2>How it reads.</h2>
<div class="dc-chips">{chips}</div>
<h2>Where it shows up.</h2>
<div class="dc-areas">{ar}</div>
<h2>Is it you?</h2>
<p class="dc-lead" style="margin-top:0">The game works it out from your answers, and guesses things about you before you say them. You may see yourself in more than one type. It shows the closest.</p>
<div class="dc-cta"><a class="btn pri xl" href="/play/" data-umami-event="type_play_click">Find your type{GO}</a><a class="btn" href="/play/types/">See every type</a></div>
<h2>The other types.</h2>
<div class="dc-more">{others}</div>'''
    page(f'play/types/{t["k"]}/', f'{t["name"]} | Neocast', f'{t["name"]}: {t["line"]} One of the types the Neocast game reads from your answers.', body, f'{t["name"]}.')
cards = ''.join(f'<a class="dc-type glass" href="/play/types/{t["k"]}/"><b>{esc(t["name"])}</b><span>{esc(t["line"])}</span></a>' for t in _bank['archetypes'])
body = f'''<header class="dc-head plain"><div><p class="dc-eyebrow g">The Neocast game</p><h1>Which one <span class="gt">are you?</span></h1></div></header>
<p class="dc-lead">The game reads a type from your answers. It guesses first, you tell it if it’s right.</p>
<div class="dc-types">{cards}</div>
<div class="dc-cta"><a class="btn pri xl" href="/play/" data-umami-event="type_play_click">Find your type{GO}</a></div>'''
page('play/types/', 'Which type are you? | Neocast', 'The types the Neocast game reads from your answers. It guesses first, you tell it if it’s right.', body, 'Which one are you?', wide=True)
stub('types', 'play/types/', 'Which type are you? | Neocast', 'The types the Neocast game reads from your answers.')

# ---------------------------------------------------------------- founding members (drafted from the Dec 9 research;
# prices are planned, nothing is charged; the spot is a free account made by the date). No "first 1,000": the page
# can't show how many spots are left, so a cap would make "Save my spot" a promise it can't check.
FD = FOUNDING
body = f'''<header class="dc-head plain"><div><p class="dc-eyebrow g">Founding members</p><h1>Be a founding <span class="gt">member.</span></h1></div></header>
<div class="fd-price"><b>${FD['price']}</b><span>a year, for as long as you stay. Plus will be ${FD['plus']}.</span></div>
<div data-fd-open>
<p class="dc-lead">Paid plans aren’t open yet. Create your free account by {FD['by_short']} and the founding price is yours when they do. You pay nothing today.</p>
<div class="dc-cta"><a class="btn pri xl" href="{SIGNUP}" data-umami-event="founding_click">Save my spot{GO}</a><a class="btn" href="/play/">Play the game first</a></div>
</div>
<div data-fd-closed hidden>
<p class="dc-lead">The founding window closed on {FD['by']}. Accounts made by then keep the founding price when paid plans open.</p>
<div class="dc-cta"><a class="btn pri xl" href="/play/">Play the game{GO}</a></div>
</div>
<script>if(Date.now()>=Date.parse('{FD['until']}')){{document.querySelector('[data-fd-open]').hidden=true;document.querySelector('[data-fd-closed]').hidden=false}}</script>
<div class="fd-proof"><span><i></i>0 ads, ever.</span><span><i></i>Your data. Your rules.</span></div>
<h2>What’s planned.</h2>
<div class="fd-tiers">
  <article class="fd-tier glass"><span class="dc-chip">Open now</span><h3>Free</h3><p class="pr">$0</p><p>The game, your map and a pick with the reason. See, fix, export or delete everything, any time.</p></article>
  <article class="fd-tier glass on"><span class="dc-chip g">Founding price ${FD['price']}</span><h3>Plus</h3><p class="pr">${FD['plus']} a year<small>Planned</small></p><p>Every pick and plan you want, the full read on why you love what you love, and your year rewound in depth.</p></article>
  <article class="fd-tier glass"><span class="dc-chip">Planned</span><h3>Together</h3><p class="pr">${FD['together']} a year<small>For up to five people</small></p><p>Plans that work for everyone in the group.</p></article>
</div>
<p class="dc-fine">Founding members are accounts created by {FD['by']}. When paid plans open, a founding member can start Plus at ${FD['price']} a year, and it stays ${FD['price']} for as long as they keep it. Plans and prices are planned and can change before they open; the founding price won’t. There is nothing to pay or enter today, and you can delete your account whenever you like.</p>'''
page('play/founding/', 'Founding members | Neocast', f'Be a founding member of Neocast: ${FD["price"]} a year for as long as you stay, held with a free account made by {FD["by_short"]}. Nothing to pay today. 0 ads, ever.',
     body, 'Be a founding member.')
stub('founding', 'play/founding/', 'Founding members | Neocast', f'${FD["price"]} a year for as long as you stay, held with a free account. Nothing to pay today.')
print('built', n_app, 'app pages, the apps index,', len(_bank['archetypes']), 'type pages, founding;', len(SITEMAP), 'in the sitemap')
