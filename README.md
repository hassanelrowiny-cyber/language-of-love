# the language of love 🌸

An interactive **3D** animated **bouquet of roses** formed from thousands of
tiny phrases in many languages, built with Three.js WebGL. Eight roses —
a large centre head with red, purple and cream accents among the main
colour — bloom one after another above green stems that converge into a
blush paper wrap tied with a ribbon. The phrases are instanced quads
sampling one text atlas (one draw call for all of them), laid tangent to
layered petal bands that wrap each spherical rose head (golden-angle
phyllotaxis), morphing from closed buds to open blooms, with a scripted
camera that frames the whole bouquet and orbits it in the finale.

The page title says it all, in clear space above the bouquet:

> *Since I couldn't give you a real bouquet, I made one for you.*

## The two versions

- **`password/` — "you are so beautiful"** 🔐
  A password screen comes first. With the correct password the gate fades,
  the bouquet (formed from *"you are so beautiful"* in 82 languages)
  blooms, and Hassan's music (`password/music.mp3`, 2:30) starts with a
  gentle fade-in and loops. A small **Music on/off** button sits in the
  top-right margin. The MP3 is bundled, so it works offline too.
- **`ready/` — "I love you"** 🌹
  A popup asks **"are u ready"**; clicking **Yes, start** closes it and the
  animation (formed from *"I love you"* in 124 languages) starts. No
  password, no music.
- **`index.html`** — a simple chooser linking to both versions.

Both versions share the same 3D bouquet engine in `shared/`:
`flower.js`, `flower.css`, `languageData.js` ("I love you", 124 languages)
and `beautifulData.js` ("you are so beautiful", 82 languages). The on-screen
language counter is computed from the data, so it always shows the real count.
The sentence counter animates up to 22,186. The animation runs
scattered phrases → converge → stems grow → buds form → buds bloom
(centre first, then the outer heads) → camera orbit finale, over about
18 seconds. Nothing overlays the bouquet: the title is a header above it,
counters sit in the top-left margin, the phrase card appears in the side
margin (or above the controls on mobile), and controls are a bottom bar.

## Interactions

- Drag to orbit in 3D, scroll or pinch to zoom (OrbitControls)
- Play / Pause / Replay and a progress slider (controls the sentence count)
- Stage buttons: **bud → stem → bloom → quote**
- Bouquet colours: pink, red, purple, gold (accent roses stay harmonious)
- Auto-rotate toggle (off automatically with `prefers-reduced-motion`)
- Tap/click the bouquet, or **Random phrase**, to see a phrase large with
  its language name
- Search a language to highlight its phrases in the bouquet
- Password version: **Music on/off** button (top-right) mutes/unmutes

## Run locally / download as ZIP

**Easiest:** click **Download ZIP** on the home page (or on GitHub use
**Code → Download ZIP**), unzip it anywhere, and double-click `index.html`.
It works straight from `file://` — Three.js and the music MP3 are bundled
locally, with no CDN, no ES modules, no `fetch()` of local files, and
classic `<script src>` tags with relative paths only. No internet is
needed at all. The ZIP is about 2.5 MB, almost all of it the music.

A static server also works, for example:

```sh
cd language-of-love
python3 -m http.server 8000
# open http://localhost:8000/
```

Relative paths are used throughout, so it also works as-is on GitHub Pages
(serve the repository root, or point Pages at this folder). The password
check uses the Web Crypto API where available, with a pure-JS SHA-256
fallback so the gate also works from `file://`.

## Tech

Plain HTML/CSS/JavaScript plus **Three.js r128** (MIT licence, bundled in
`shared/vendor/` with its licence file, including the classic-script
OrbitControls build) — no build step and no runtime CDN or external
service. About 22,000 phrase instances on desktop (14,000 on mobile) are
drawn as instanced surface-tangent quads from one canvas text atlas in a
single draw call, mapped to the 22,186-sentence counter.

## Important notes

- **The password screen is a front-end gate only.** Only a SHA-256 hash of
  the password is stored in the code (the plain password appears nowhere in
  this project), but anyone who can read the page source can bypass the gate.
  It is a romantic lock, not real security — do not put anything private
  behind it.
- **Music** is Hassan's own audio file, converted to
  `password/music.mp3` (128 kbps MP3, 2:30, about 2.3 MB). It starts only
  after the password succeeds (a user gesture, so autoplay with sound is
  allowed), fades in, and loops until muted with the Music button. To swap
  the song, replace that file or change `MUSIC_MP3` in `password/index.html`.
