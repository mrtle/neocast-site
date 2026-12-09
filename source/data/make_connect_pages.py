#!/usr/bin/env python3
"""Make source/data/connect-pages.json from the backend's sync catalog (Dec 9 2026).

    python3 source/data/make_connect_pages.py /path/to/VedSoni-dev/neocast [--review]

The backend's catalog (apps/sesh/server/catalog-assets/sync-catalog.json) is the authority on which apps Neocast offers
and by which routes. The site publishes a page per app from it, so this keeps only what a page shows and only what a
person does themselves:
  - apps whose status is "on";
  - three kinds of route: a data download ("export"), screenshots, and a link the person shares. The agent-side routes
    (browser look, public profile fetches, APIs, connectors, MCP) are left out: their notes are written for an agent;
  - the catalog's wording, turned from "the person" to "you" and from "your agent" to "your AI". Shared-link routes
    get one plain sentence instead of the catalog's technical note.
Nothing here is invented: what an app teaches, what a route reads and what it leaves out are the catalog's own lines.
--review prints every line the rewording touched, and every line that still needs a human look.
"""
import json, re, sys, pathlib, collections

S = pathlib.Path(__file__).resolve().parents[2]
src = pathlib.Path(sys.argv[1]) / 'apps/sesh/server/catalog-assets/sync-catalog.json'
review = '--review' in sys.argv
cat = json.loads(src.read_text())
site = {a['n']: a for a in json.loads((S / 'assets/connect.json').read_text())['apps']}   # the icons the site already ships

KINDS = {'export': 'Download your data', 'screenshot': 'Screenshots', 'share_link': 'Share a link'}
WAIT = {'instant': 'Ready at once', 'minutes': 'Takes minutes', 'hours': 'Takes hours', 'days': 'Takes a few days', 'weeks': 'Can take weeks'}
VERB = {'follows': 'follow', 'shares': 'share', 'pastes': 'paste', 'picks': 'pick', 'wants': 'want', 'names': 'name', 'writes': 'write',
        'scrobbles': 'scrobble', 'has': 'have', 'is': 'are', 'was': 'were', 'taps': 'tap', 'opens': 'open', 'copies': 'copy', 'approves': 'approve',
        'adds': 'add', 'turns': 'turn', 'requests': 'request', 'downloads': 'download', 'chooses': 'choose', 'uses': 'use', 'goes': 'go'}

# plain words for the few catalog lines written for an engineer, and the site's rule against the word "taste"
PLAIN = [('ip_addr, user agent and location fields; Technical log information; payments.', 'IP address, device and location fields; technical logs; payments.'),
         ('Workout elements in export.xml: workoutActivityType, date and duration.', 'Workouts in export.xml: the type, date and duration of each.'),
         ('Every Record element, clinical records,', 'Every other record: clinical records,'),
         ('Talk links with public oEmbed', 'Talk links'),
         ('Little about taste beyond that.', 'Little about what you love beyond that.'),
         ('It records video and does not track taste.', 'It records video and keeps no track of what you like.')]

def you(t):
    """the catalog speaks to an agent about "the person"; a page speaks to the person"""
    if not t: return ''
    o = t
    t = re.sub(r'\s+as the person\b', '', t)   # "Sign in at X as the person" -> "Sign in at X"
    t = re.sub(r"\bthe person's own\b", 'your own', t); t = re.sub(r"\bThe person's own\b", 'Your own', t)
    t = re.sub(r"\bthe person's\b", 'your', t); t = re.sub(r"\bThe person's\b", 'Your', t)
    # "Person opens Settings ... and pastes the link" -> "Open Settings ... and paste the link"
    def lead(m):
        v = VERB.get(m.group(1), m.group(1)); return v[0].upper() + v[1:]
    if re.match(r'Person (\w+)', t):
        t = re.sub(r'^Person (\w+)', lead, t)
        t = re.sub(r'\band (\w+)\b', lambda m: 'and ' + VERB.get(m.group(1), m.group(1)), t, count=1)
    t = re.sub(r'\b[Tt]he person (\w+)', lambda m: ('You ' if m.group(0)[0] == 'T' else 'you ') + VERB.get(m.group(1), m.group(1)), t)
    t = re.sub(r'\bthe person\b', 'you', t)
    t = re.sub(r'\b([Yy])our agent\b', r'\1our AI', t); t = re.sub(r'\b[Tt]he agent\b', lambda m: 'Your AI' if m.group(0)[0] == 'T' else 'your AI', t)
    t = re.sub(r'\bthey share\b', 'you share', t)
    t = re.sub(r"\bif you are signed in\b", 'if you’re signed in', t)
    t = t.replace("'", '’')
    for old, new in PLAIN: t = t.replace(old, new)
    return t

# a step reads as an instruction: "You paste recipe links" -> "Paste recipe links", "You copy ... and pastes it" -> "Copy ... and paste it"
def do(t):
    m = re.match(r'You (\w+)\b', t)
    if not m: return t
    t = m.group(1)[0].upper() + m.group(1)[1:] + t[m.end():]
    return re.sub(r'\band (\w+)\b', lambda x: 'and ' + VERB.get(x.group(1), x.group(1)), t, count=1)
# sentences written for the agent, about how a link gets read
AGENT_NOTE = re.compile(r'oEmbed|\bAPI\b|resolv|lookup|metadata|pages are public', re.I)

def slug(i): return re.sub(r'[^a-z0-9]+', '-', i.lower()).strip('-')

out, touched, flagged, seen = [], [], [], set()
for a in cat['apps']:
    if a['status'] != 'on': continue
    routes = []
    for r in a['routes']:
        if r['kind'] not in KINDS: continue
        steps = do(you(r['steps']))
        if r['kind'] == 'share_link':
            # the catalog's own step, without the sentence that tells an agent how the link is read
            steps = ' '.join(x for x in re.split(r'(?<=[.!?])\s+', steps) if x.strip() and not AGENT_NOTE.search(x))
            if not steps: steps = f"Paste the {you(r['label']).lower()} you want your AI to read."
        elif not steps: steps = f"Open {a['name']}, take screenshots of the screens named below and give them to your AI."
        if steps != (r['steps'] or '').replace("'", '’'): touched.append((a['name'], r['steps'], steps))
        reads, skip = you(r.get('reads')), you(r.get('skip'))
        for f, raw, new in (('reads', r.get('reads'), reads), ('skip', r.get('skip'), skip)):
            if raw and new != raw.replace("'", '’'): touched.append((a['name'] + ' ' + f, raw, new))
        for t in (steps, reads, skip):
            if re.search(r'\b(person|they|agent|Agent|token|API|oEmbed|developer|credentials)\b', t) and not re.search(r'agent chats|travel agent|user agent', t): flagged.append((a['name'], r['kind'], t))
        url = r.get('url') if r.get('official') and str(r.get('url') or '').startswith('https://') and r['kind'] == 'export' else ''
        routes.append({'kind': r['kind'], 'label': you(r['label']), 'steps': steps, 'reads': reads, 'skip': skip,
                       'wait': WAIT.get(r.get('wait') or '', ''), 'url': url, 'checked': r.get('verified') or ''})   # a date only where the catalog has one
    if not routes: continue
    s = slug(a['id']); assert s and s not in seen, s; seen.add(s)
    icon = site.get(a['name'], {}).get('cell')
    out.append({'id': s, 'name': a['name'], 'cat': a['category'], 'learns': you(a['learns']), 'cell': icon, 'routes': routes})

cats = [{'key': c['key'], 'name': c['name']} for c in cat['categories'] if any(a['cat'] == c['key'] for a in out)]
# what is left out on purpose, in the catalog's words: the reasons that name a kind of data, never an app
REASONS = ['Messages and DMs are never read.', 'No bank, card or payment data at launch.', 'No brokerage, crypto or investment data at launch.',
           'Dating data is excluded at launch.', "Children's data and family location trackers are excluded at launch.",
           'Kids apps hold children’s data, so Neocast leaves them out.', 'Healthcare apps hold health conditions, records and insurance data.']
have = {a['excluded_reason'] for a in cat['apps'] if a['status'] == 'excluded'}
left_out = [r.replace("'", '’') for r in REASONS if r in have]
data = {'version': cat['version'], 'checked': cat['checked'], 'kinds': KINDS, 'cats': cats, 'apps': out, 'left_out': left_out}
(S / 'source/data/connect-pages.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
kinds = collections.Counter(r['kind'] for a in out for r in a['routes'])
print(f"{len(out)} apps, {sum(kinds.values())} routes {dict(kinds)}, {sum(1 for a in out if a['cell'] is not None)} with an icon, {len(cats)} categories, {len(left_out)} left-out reasons")
if review:
    print(f'--- reworded ({len(touched)}):')
    for n, a, b in touched: print(f'  [{n}] {a}\n      -> {b}')
    print(f'--- still needs a look ({len(flagged)}):')
    for n, k, t in flagged: print(f'  [{n} / {k}] {t}')
