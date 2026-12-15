# the language of love 🌸

An interactive animated flower formed from thousands of tiny phrases in many
languages — a pink rose with a green stem and leaves, drawn as text particles
on a canvas (no per-sentence DOM elements).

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

Both versions share the same flower engine in `shared/`:
`flower.js`, `flower.css`, `languageData.js` ("I love you", 124 languages)
and `beautifulData.js` ("you are so beautiful", 82 languages). The on-screen
language counter is computed from the data, so it always shows the real count.
The sentence counter animates up to 22,186.

## Interactions

- Drag to rotate/tilt, scroll or pinch to zoom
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
It works straight from `file://` — vanilla Canvas 2D + plain CSS/JS, no CDN,
no ES modules, no `fetch()` of local files, classic `<script src>` tags with
relative paths only. The only online dependency is the YouTube music embed in
the password version; offline, the animation still runs and a note says the
music needs internet.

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

Plain HTML/CSS/JavaScript, Canvas 2D text particles (~3,200 rendered
particles mapped to the 22,186-sentence counter), no build step, no
dependencies. The only external service is YouTube (music, below).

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
