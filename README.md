# the language of love 🌸

An interactive **3D** animated flower formed from thousands of tiny phrases
in many languages — a pink rose with a green stem and leaves, built with
Three.js WebGL. The phrases are instanced quads sampling one text atlas
(one draw call for all of them), laid tangent to layered petal bands that
wrap a spherical rose head (golden-angle phyllotaxis), morphing from a
closed bud to a round open bloom — stem phrases stay camera-facing so they
stay legible in close-up —
with a scripted camera that zooms in and orbits the finished flower.

## The two versions

- **`password/` — "you are so beautiful"** 🔐
  A password screen comes first. With the correct password the gate fades,
  the flower (formed from *"you are so beautiful"* in 82 languages) blooms,
  and music starts from the bridge of **"We Are The People" by Empire of the
  Sun** at **3:07** — *"I know everything about you / You know everything
  about me"* — shown as a quote on screen.
- **`ready/` — "I love you"** 🌹
  A popup asks **"are u ready"**; clicking **Yes, start** closes it and the
  animation (formed from *"I love you"* in 124 languages) starts. No
  password, no music.
- **`index.html`** — a simple chooser linking to both versions.

Both versions share the same 3D flower engine in `shared/`:
`flower.js`, `flower.css`, `languageData.js` ("I love you", 124 languages)
and `beautifulData.js` ("you are so beautiful", 82 languages). The on-screen
language counter is computed from the data, so it always shows the real count.
The sentence counter animates up to 22,186. The animation runs
scattered phrases → converge → stem grows → bud forms → bud opens/blooms →
camera zoom + orbit → quote, over about 18 seconds.

## Interactions

- Drag to orbit in 3D, scroll or pinch to zoom (OrbitControls)
- Play / Pause / Replay and a progress slider (controls the sentence count)
- Stage buttons: **bud → stem → bloom → quote**
- Flower colours: pink, red, purple, gold
- Auto-rotate toggle (off automatically with `prefers-reduced-motion`)
- Tap/click the flower, or **Random phrase**, to see a phrase large with its
  language name
- Search a language to highlight its phrases in the flower

## Run locally / download as ZIP

**Easiest:** click **Download ZIP** on the home page (or on GitHub use
**Code → Download ZIP**), unzip it anywhere, and double-click `index.html`.
It works straight from `file://` — Three.js is bundled locally in
`shared/vendor/`, with no CDN, no ES modules, no `fetch()` of local files,
and classic `<script src>` tags with relative paths only. The only online
dependency is the YouTube music embed in the password version; offline, the
animation still runs and a note says the music needs internet.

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
OrbitControls build) — no build step and no runtime CDN. About 22,000 phrase
instances on desktop (14,000 on mobile) are drawn as instanced surface-tangent quads from
one canvas text atlas in a single draw call, mapped to the 22,186-sentence
counter. The only external service is YouTube (music, below).

## Important notes

- **The password screen is a front-end gate only.** Only a SHA-256 hash of
  the password is stored in the code (the plain password appears nowhere in
  this project), but anyone who can read the page source can bypass the gate.
  It is a romantic lock, not real security — do not put anything private
  behind it.
- **No audio file is included in this project.** Music streams from the
  official YouTube embed of "We Are The People" by Empire of the Sun, created
  only after the password succeeds (so autoplay with sound is allowed), and
  starting at 3:07. The player stays small and visible in the corner with
  pause/mute controls, per YouTube's embed terms. If autoplay is blocked, a
  "Tap to play music" button appears.
