# neocast.us

The landing page for **Tastebud** by Neocast: “Your Tastebud.” and Start Now, then a solar system of forty categories you orbit one at a time, one scroll per category. Built from Martin’s Oct 24, 2026 memo (v5) and his Oct 25, 2026 notes (v6): the main text and button shine first, the map pulls up as you scroll, the whole system fills the screen, then the camera orbits every category with “Create your own tastebud.” and Start Now under it.

Static, single page, served by GitHub Pages from the repository root (custom domain in `CNAME`; pushing `main` deploys).
Earlier versions: v5 (the map-only landing) is commit `5faf8f7`; the full v4 page (Tastebud story, app, media chapter, founders) is kept on branch `parent-site-backup-v4` for a future parent-company site; v1 (black and white) on `v1-black-and-white`.

## Every push ships everywhere

Martin’s rules: every change here also goes to Vedant’s repo, `VedSoni-dev/neocast` (Oct 30, 2026), and “update the game in every push” (Nov 5, 2026). The landing and the whole life map game (`/play`: engine, page, styles, bank, looks, sounds) run in three places: here (neocast.us, GitHub Pages), neocast.live (built from this repo too, see below) and the account app, which replays saved games with the same engine and bank (`apps/sesh/web/public/play` in Vedant’s repo). Every push:

1. `python3 source/build.py`, then commit and push `main` here.
2. In a clone of Vedant’s repo, pull `main` and look for concurrent work on the same files first.
3. `python3 source/sync_vedant.py <that clone>` copies everything (keeping that repo’s local edits: account links on app.neocast.live, the custom cursor off) and exits 1 if anything still differs; `--check` only checks.
4. Commit and push `main` there. Railway deploys the account app (`apps/sesh`) and the backend (`apps/neocast`) from it when their folders change.

**How neocast.live gets this site** (Vedant’s `docs/DEPLOYMENT.md`, Oct 30, 2026): the landing, `/assets` and `/play` on neocast.live come from this repo’s `main`, built with the root `Dockerfile` and `deploy/Caddyfile` on the Railway service `neocast-site`; every other path goes to the backend. Railway can’t watch this repo itself, so a check on Vedant’s laptop looks at `main` every two minutes and deploys a new commit. It only runs while his laptop and that check are on: if neocast.live lags (compare `play.js?v=` on neocast.live/play with neocast.us/play), ask Vedant, then push a new commit here once he says the check is running (Nov 24, 2026: the Nov 19 commits waited until then).

## December 9, 2026: the year-end way in, a daily call, a card to share

Built from the Dec 9 product research (“Making Neocast win”): ship what a static site and a client-side game can ship now.

- **Your 2026, rewound** (`/play/rewind/`, short address `/rewind/`; `assets/play/rewind.js`): ten questions about the year. Pick the three parts that filled it, name the one thing in each, answer five this-or-thats that Neocast calls first (the game’s sealed call), pick one word. It ends in three cards to keep, one card for the whole year, and one call about 2027 that opens on January 1. Everything is made from the answers given there and stays in the browser (`localStorage` key `neocast.rewind.2026`); nothing is sent anywhere. If the life map game was played on the same device, its map sharpens the calls (read only).
- **The daily call** (`/play/daily/`, short address `/daily/`; `assets/play/daily.js`): one of the game’s this-or-thats a day, the same for everyone (a fixed shuffle by date), with the call sealed first, a day streak, a running score and a share line that gives nothing away. Key `neocast.daily.v1`.
- **A card to share** (`assets/play/kit.mjs`): `drawCard` draws a PNG in the browser (paper and glow, the lockup file as it is, Manrope, the one gradient); `openSheet` shows it with Share (where the phone can share a file), Save image and Copy link. The game’s card carries the score (“13 of 26 things Neocast guessed about me before I said them.”, or how many it got wrong for someone hard to read), the type and the three biggest areas; its link is the same compare link as before, now with the score in it.
- **The game** (`assets/play/play.js`, `engine.mjs`): the reveal shows **Your first pick** (`E.firstPick`: one thing they haven’t been asked about that the map puts well above the usual odds, with the reason from their own answers; no percentage, because in simulation the engine’s number for a single thing runs about ten points high). Someone who came from a friend’s link sees what the game scored on their friend at the welcome, how alike they are from the second reading on, and one thing for the two of them at the reveal. The welcome has two short ways in. `E.leanOf` is the daily call’s always-on lean. The odds lines no longer say “most people”.
- **The landing:** “Start from Scratch” opens `/play/` on this site (it used to go through the backend’s `/start?path=scratch`, which only forwards to `/play`, so neocast.us visitors landed on whatever build neocast.live had). A “New · Your 2026, rewound” pill sits in the header on wide screens and under the hero button on phones tall enough to keep it clear of the map; the chooser has one line for people with a minute.
- **Where they are served:** both pages live under `/play/` so neocast.live serves them the way it serves the game (`deploy/Caddyfile` only serves `/`, `/play*` and `/assets/*` from this repo). The short addresses work on neocast.us (GitHub Pages).
- **Not here on purpose:** prices, a founding-member page, a waitlist and anything that counts visits. They need a decision or a place to store data; see the research report.

## Version 10 (Oct 27, 2026): add every app you use

Martin, Oct 27, 2026, 4:25 PM PT: after Get A Headstart, a screen to pick apps from all 600 (the v7 set), and adding one gives every way to connect it; Instagram can bring in saved folders and more.
- **The picker** (`assets/headstart.js`, `#apps`): screen 04’s look. “Add every app you use.” / “You can always add more.”, a glass panel with search, the selected count and Continue, category chips (All + 60), and the 600 icons (`assets/img/apps600/atlas-0…4.webp`, v7’s reviewed App Store art) with gradient check badges. Back, Esc and the browser’s back button return to the two options. Choices are kept in this browser only.
- **The sheet:** adding an app opens every way to bring it in, best first, from the Oct 24 playbook “Neocast: every way in, across 100 apps”: download your data, screen-record, share, forward emails, sign in, on your phone, ask your AI, request your data. The 110 researched apps have their own steps (Instagram: saved folders, all saved posts, liked posts, accounts you follow, your interests; Download your information as JSON, screen-record a saved folder, share). The rest use their category’s ways. Messages, dating, banks, investing, health records, sleep, work and school apps say what Neocast never reads.
- **Continue** goes to the setup page, `https://neocast.live/start?path=headstart&apps=…`. Nothing on this site connects or imports anything, and nothing says “Connected”: the backend can’t take these in yet (its guide lists no imports).
- Data: `source/data/connect.py` → `assets/connect.json` (loaded on first open), from `source/data/apps600.json`.

## Version 9 (Oct 26, 2026): keep scrolling, the cursor everywhere

Martin’s notes, Oct 26, 2026, 3:59 and 4:02 PM PT:
- **Labels on the first scroll.** They used to snap to 86% the moment the first scroll landed. They now keep their size through the first scroll and shrink smoothly with the move to the whole system (`sc` in `onFrame`).
- **Keep scrolling.** On the first two scroll stages (the crown and the whole system), after half a second with no scrolling, You glows a little (a soft halo that breathes and a slightly brighter sphere: `map3d.nudge`) and small grey “Keep Scrolling!” with a down arrow shows at the top left (`.nudge`). Any scroll hides both; they don’t show on the welcome or in the tour.
- **The cursor, site-wide.** The Start Now frame’s cursor (a gradient ring that trails the pointer, stretches with speed and sheds sparkles) is now on every page, including the 404: `assets/cursor.js`. Moving leaves a light trail of sparkles; over Start Now and Get A Headstart they keep coming in the brand colours, over Start from Scratch in soft greys; links and buttons make the ring a little bigger. Mouse only, with motion allowed; touch and reduced motion keep the normal cursor.
- **“Create your own tastebud.”** On hover it glows (a soft pink and magenta glow) and turns toward the cursor again, with the shine. The RGB split and the shake stay off.

## Version 8 (Oct 25, 2026, late afternoon): 40 categories, calmer first screens

Martin’s notes, Oct 25, 2026, 3:13 and 3:19 PM PT:
- **40 categories** (rings of 8, 14 and 18), ten apps each, all from the 600 icons reviewed for v7 (no new lookups). Merged: Messaging → Social, Art → Design, School and Knowledge → Learning, Kids → Family, Restaurants, Food delivery, Cooking and Groceries → Food, Outdoors → Travel, Maps and Cars → Getting around, Beauty → Fashion, Wellbeing, Sleep and Healthcare → Health, Housing → Home, Investing → Money, Productivity and Jobs → Work, Web → Tools. Every App Store category is still covered (`appStore`; `from` lists the v7 categories each one absorbed). `source/data/plan40.py` made the list.
- **Nothing passes over the category in focus.** In the tour, any other category whose cluster would overlap the focused one on screen (in front or behind) folds away: its legs pull in and its spheres shrink, and it comes back when the camera moves on (`clusterBox`, the hide value in `uFH`; `__tastebudMap.occluders()` lists anything still inside the focus, for checks).
- **A light swipe is one move.** The wheel gate (`makeGate` in `site.js`) counts a push as soon as it adds up to 6 px; before, the first event alone had to be 3 px, so gentle trackpad swipes did nothing. Momentum, late batches of events and wheel notches are still one step each.
- **Calmer first screens.** Welcome: just the Tastebud and the eight core categories (no apps yet), higher and closer under Start Now. Pull-up: those eight as a symmetric crown, with their apps growing out and every cluster turned to face you. The other rings and their orbit lines appear with the whole system. The inner ring sits symmetric about the view, the legs fan straight out (no pinwheel), the map draws at the screen’s own density (up to 2×, 2× MSAA there, stepping down if frames run slow), and the “You” label is drawn large and scaled down, so both stay sharp.

## Version 7 (Oct 25, 2026, afternoon): one move per scroll, 60 categories

Martin’s notes, Oct 25, 2026, 12:35–1:08 PM PT:
- “Your Tastebud.” is smaller (`--t-d`).
- The Start Now pill paints its gradient from the border box (`background: var(--acc) border-box`). Before, the 1.5 px border showed the gradient’s far end (purple) at the pill’s left edge.
- “Completely Free” sits in small grey type under every big Start Now (welcome, each category, home).
- **One scroll = one move.** The journey is a row of one-screen steps: welcome, map pulled up, the whole system, each of the 60 categories, home. `site.js` turns each wheel or trackpad push, swipe or arrow/Page key into exactly one step and ignores a trackpad flick’s momentum. The camera then tweens about a second to the next view, swinging round the sun between categories. Home and End jump; past the last step the page scrolls normally to the footer. The rail and Return to main jump with a quick flash.
- Lighter graphics: 60 fps cap (30 when nothing moves), canvas pixel ratio 1.5 on desktop, app spheres with fewer triangles, and smaller icon atlases (160 px cells, 5 atlases instead of 8, about 40% less texture memory).
- **60 broad categories**, 10 apps each (600 official App Store icons). Small ones like Coffee, Golf and Puzzles were folded into bigger ones. Media stays split (Movies, TV, Live TV, Creators, Filmmaking, Music, Music production, Radio, Podcasts, Books, Audiobooks…). Family and AI are new, and together the categories cover every App Store category plus iMessage Stickers. Each category in `source/apps.json` lists the App Store categories it covers (`appStore`) for mapping a phone’s apps later.

## Version 6 (Oct 25, 2026): the solar system

- **Welcome frame:** “Your Tastebud.”, Start Now and “Scroll to see the full map” have the screen; the system sits low under them and a soft lens clears the space around the copy.
- **Scroll a little:** the map pulls up. **A little more:** the whole system fills the screen, the Tastebud massive in the middle and the spheres shrinking to fit: 50 categories on three rings, each with ten legs, each leg ending in an app’s official App Store icon on a glossy sphere. Category spheres carry an icon for the category (a music note for Music, a TV for Shows, a rollercoaster for Theme parks).
- **Keep scrolling:** the tour. The camera orbits round the sun to each of the 50 categories in turn (`PHASE` in `map3d.js`). The one in focus keeps its colour and is framed between the header and the copy; the others grey out, fade toward paper, sink and step aside. Under it: the category name, “Create your own tastebud.” (gradient, follows the cursor with a tilt, a highlight and an RGB split) and Start Now. A lens eases the map away from the copy; category changes flash a short RGB glitch. A rail of 50 ticks on the left jumps to any stop.
- **Home:** after Social the system drops low again under “Your Tastebud.” and Start Now.
- **Bottom right:** Return to main (from the first screen down) above the Neocast AI chat circle, which opens a small panel to start setup in ChatGPT or Claude, or copy the setup prompt.
- **Header:** the logo, plus a small Start Now whenever no other Start Now is on screen.
- **Reduced motion:** still views only (welcome, the whole system, each category, home). **No WebGL or no JavaScript:** the welcome frame with a picture of the system (`assets/img/map-poster.webp`) and Start Now.

## Files

- `source/index.src.html` → `index.html`. Edit the source, then run `python3 source/build.py`: it writes the map data and a screen-reader list of the apps from `source/apps.json`, and versions `site.css`, `site.js`, `cursor.js` and `map3d.js` by content hash (GitHub Pages caches for about ten minutes). Never edit `index.html` by hand.
- `assets/site.css`, `assets/site.js`, `assets/cursor.js` (the site-wide cursor, also on the 404): edit directly, then rebuild. `site.js` places the labels, runs the tour copy, the rail, the dock and the lens, and tells the map the free space for each stop (`map3d.frame`).
- `source/map3d/map3d.js` → `assets/map3d.js` (three.js r169, bundled and self-hosted, loaded after first paint): rings, legs, spheres (instanced, with the icon projected onto the front so it reads flat), the camera journey, focus and push-aside, the post pass (lens, glitch, flare). `cd source/map3d && npm install && npm run build`, then rebuild the page. Add `?still3d` to the URL to draw without the loop (for headless checks); `window.__tastebudMap.rects()` returns the screen boxes of the spheres in focus.
- `source/apps.json`: the 40 categories in tour order (with the App Store categories each covers) and the 400 apps (ten each) with App Store id, seller, URL, atlas cell and sphere colour (the icon’s own border colour). `source/data/plan60-v7.json` is the v7 plan the icons were fetched from; `source/data/plan40.py` picked the 40.
- `assets/img/apps/atlas-0…2.webp` (2048 px) and `atlas-0…2-sm.webp` (1024 px, for small screens): the 400 icons, 12 × 12 cells of 160 px, in the order of `source/apps.json` (v8 repacked them from the v7 atlases, unchanged). Official App Store artwork from the iTunes Search/Lookup API, fetched Oct 25, 2026 (some apps show their seasonal icon that week), cropped 4% to hide baked rims. Never redrawn or recoloured.
- `assets/img/apps/glyphs.webp`: the 40 category icons, Lucide icons (ISC licence), stroked in the brand gradient.
- `assets/img/map-poster.webp` and `assets/img/og.png`: rendered from the live scene (the whole system; the welcome frame at 1200 × 630).
- Look: paper `#F6F3F0` with the app’s glow, ink `#181818`, Manrope only, one accent (the brand gradient `#FD9013 → #FD3155 → #E409CF → #4315FF`) on “Tastebud.”, Start Now, the subheading, the Tastebud and the legs. No lavender.
- `assets/brand/`: Martin’s Oct 24, 2026 brand-standard vector logos (kit crops, unedited). Never retype, redraw, recolour or stretch them.
- `assets/fonts/`: Manrope variable (SIL Open Font License).
- Start Now opens the “Let’s map out your tastebud!” frame (v8); without JavaScript it goes to `https://neocast.live/tastebud`. The example-map line was removed on Martin’s request (Oct 25, 2026, 5:57 PM).

## Rule for every Neocast page

Give the main action room to shine. When something is in focus (a headline, a category, a button), clear, push aside, grey out, blur or lens-distort what is around it rather than letting it compete.
