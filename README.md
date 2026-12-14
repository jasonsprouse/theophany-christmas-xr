# The Physics of Theophany: Christmas XR Exhibit

[![Live WebXR Exhibit](https://img.shields.io/badge/LIVE_WEBXR_EXHIBIT-jasonsprouse.github.io%2Ftheophany--christmas--xr-d9ad50?style=for-the-badge&logo=github)](https://jasonsprouse.github.io/theophany-christmas-xr/)
[![Guided Tour](https://img.shields.io/badge/LAUNCH_GUIDED_TOUR-%3Ftour%3D1-70c8ff?style=for-the-badge)](https://jasonsprouse.github.io/theophany-christmas-xr/?tour=1&enter=1)
[![Courtyard Drone Show](https://img.shields.io/badge/FOUNTAIN_%26_DRONE_SHOW-%3Fspawn%3Dfountain-52c47c?style=for-the-badge)](https://jasonsprouse.github.io/theophany-christmas-xr/?spawn=fountain&enter=1&act=1)

An interactive **WebXR / VR and Desktop 3D Christmas Art Exhibition** built with Three.js `0.160.0` (matching the static WebXR architecture of [`physics-of-theophany-xr`](https://github.com/jasonsprouse/physics-of-theophany-xr) and [`gfp-investor-xr`](https://github.com/jasonsprouse/gfp-investor-xr)).

---

## About the Exhibit

This seasonal WebXR installation explores how a single contemplative visual motif can move across media—from photography to architectural sculpture, etched holiday glass, choral soundscape, and choreographed night-sky light.

The central line-art motif is traced from *The Miracles of the Holy Spirit*, a set of 35 mm photographs taken through the curved acrylic viewing tunnel of the **Dallas World Aquarium on September 19, 2005**. Here, those flowing refractive contours are reimagined in three linked expressions:

1. **The Vaulted Sanctuary Centerpiece:** Inspired by the museum gallery concept below, a carved stone crypt hall frames an etched crystal glass slab set between four backlit alabaster filigree pillars on a circular mahogany plinth encircled by ten embossed bronze medallions and an engraved brass plaque (*"11:11 · The Physics of Theophany · Miracles of the Holy Spirit · Divine Providence"*).
2. **Etched Crystal Christmas Ornaments:** Along the stone alcoves stand twenty decorated evergreens hung with beveled diamond glass ornaments faithfully modeled on the physical ornaments below—each inspectable up close in 3D/VR.
3. **The Snowlit Fountain Courtyard & Drone Show:** Stepping toward the tall oak cathedral doors at the far end of the hall causes them to swing open to a bronze bell chime, revealing falling winter snow, a color-synced three-tier fountain, and a 1,600-drone volumetric show rising into the moonlit aurora sky.

### Visual Inspiration & Reference Artwork

| Vaulted Gallery Centerpiece Concept | Physical Etched Diamond Glass Ornaments |
| :---: | :---: |
| ![Exhibit Concept — The Physics of Theophany Vaulted Hall](assets/exhibit-concept.jpg) | ![Etched Diamond Glass Christmas Ornaments — Miracles of the Holy Spirit](assets/ornaments-photo.jpg) |
| *Architectural concept showing the backlit filigree pillars, central etched glass slab, circular mahogany plinth, embossed bronze medallions, and front lectern plaque.* | *Physical beveled diamond crystal ornaments hung on a lit evergreen, etched with the theophany line art, twin `\|\|` marks, and bottom inscription.* |

---

## Live Production Deep Links

Open directly on desktop, mobile, or in a WebXR headset browser (Meta Quest, Apple Vision Pro, PC VR):

- **Main Entrance (Free Roam):** https://jasonsprouse.github.io/theophany-christmas-xr/
- **70-Second Cinematic Guided Tour:** https://jasonsprouse.github.io/theophany-christmas-xr/?tour=1&enter=1
- **Centerpiece Sculpture & Tilted Plaque:** https://jasonsprouse.github.io/theophany-christmas-xr/?spawn=exhibit&enter=1
- **Perimeter Christmas Tree & Ornaments:** https://jasonsprouse.github.io/theophany-christmas-xr/?spawn=tree&enter=1
- **Animated Oak Cathedral Doors:** https://jasonsprouse.github.io/theophany-christmas-xr/?spawn=door&enter=1
- **Fountain Courtyard & 1,600-Drone Show (`act=1..8`):** https://jasonsprouse.github.io/theophany-christmas-xr/?spawn=fountain&enter=1&act=1
- **Balanced Performance Mode (No Desktop Bloom/Shadows):** https://jasonsprouse.github.io/theophany-christmas-xr/?quality=balanced

---

## v2 Walkthrough & Technical Breakdown

### 1. Procedural PBR Materials & Textures ([`js/textures.js`](js/textures.js))
All architectural surfaces use deterministic procedural diffuse, bump, and roughness maps generated on load with zero external 3D asset packs:
- Carved limestone masonry walls and vaulting with recessed mortar relief and warm sconce catch-lights.
- Polished cathedral flagstone floors inside and damp specular winter pavers outside in the courtyard.
- Varnished mahogany plinth woodgrain, heavy oak door planks, backlit alabaster filigree lattice panels, 10 unique embossed bronze medallions (`I–X`), etched ornament typography, and crystalline snowflake sprites.

### 2. Vaulted Crypt Hall, Centerpiece & Animated Doors ([`js/hall.js`](js/hall.js))
- **Architecture:** Ribbed Romanesque/Gothic stone bays with sculpted column bases/capitals, bronze keystones, flickering wrought-iron wall candle sconces, floating golden dust motes, and framed gallery prints of both source images on the entrance wall.
- **Interactive Centerpiece:** Two-tier mahogany plinth with brass molding, **10 clickable embossed bronze medallions** (each triggering a reflection from Lux), a `32°` museum-lectern plaque, **4 backlit filigree pillars**, and a physical crystal glass pane driven by a custom GLSL contour-energy shader. Press `L` or click the glass pane to cycle **Cathedral Warm**, **Prismatic Crystal**, and **11:11 Resonance** lighting.
- **Animated Double Oak Doors:** Arched oak doors fitted with wrought-iron straps, brass pull rings, and Cross Pattée emblems swing outward automatically as you approach, ringing a bronze cathedral bell and launching the outdoor drone swarm on first exit.

### 3. Organic Christmas Trees & 3D Ornament Inspector ([`js/trees.js`](js/trees.js))
- **20 Decorated Evergreens:** 14 indoor alcove trees with wrapped gifts at their bases plus 6 snow-dusted courtyard trees, built from 7-tier sculpted scalloped pine boughs, spiral gold garlands, instanced twinkling fairy lights, and reflective crimson/gold/pearl baubles.
- **Interactive 3D Crystal Ornament Inspector:** Every indoor tree carries beveled `ExtrudeGeometry` diamond ornaments etched with `assets/theophany-lineart.jpg` and bottom typography. Click (or VR-trigger) any ornament to inspect a magnified, rotatable 3D crystal ornament framed against a gold-rimmed obsidian velvet loupe.

### 4. Winter Courtyard, Falling Snow & Color-Synced Fountain ([`js/courtyard.js`](js/courtyard.js))
- **Winter Night Environment:** Wet stone pavers, snow-dusted perimeter balustrades, wrought-iron street lanterns, **4 clickable stone viewing benches** (sit back with a tilted skyward gaze for the drone show), crescent moon and northern aurora sky shader, soft rolling hills with layered pines and twin abbey spires, and `2,400` falling snowflakes clipped strictly outside the hall.
- **Synchronized 3-Tier Fountain:** Custom GLSL rippling basin water shader, `3,200` water jet and cascade particles (including 8 inward dancing rim jets), and underwater lights that automatically shift color to match each active drone formation overhead.

### 5. 1,600-Drone Volumetric 3D Show ([`js/drones.js`](js/drones.js))
Upgraded to **1,600 volumetric 3D drones** with staggered wave liftoff from the distant terrace and 8 choreographed 3D formations (auto-cycling, or press `1–8` / `Space` to relaunch):
1. **Star of Bethlehem** *(3D radiating octagram — warm gold & white)*
2. **3D Christmas Tree** *(emerald cone, climbing gold ribbon, jewel ornaments, crown star)*
3. **Templar Cross Pattée** *(deep crimson core with burnished gold rim)*
4. **Crystal Diamond Ornament** *(rotating 3D beveled diamond with `||` marks & eyelet)*
5. **The Theophany Figure** *(sampled directly from `assets/theophany-lineart.jpg`)*
6. **9-String Celestial Harp** *(3D golden frame with vibrating harmonic strings)*
7. **11:11 Cathedral Monolith** *(flanked by twin golden columns)*
8. **NOËL Grand Finale** *(festive crimson & gold encircled by a halo ring)*

| Act 1 · Star of Bethlehem & Courtyard Fountain | Act 2 · 3D Christmas Tree & Synced Emerald Fountain |
| :---: | :---: |
| ![Courtyard Fountain, Snowfall, Rolling Hills Horizon, and Act 1 Star of Bethlehem 3D Drones](docs/screenshots/courtyard-star-of-bethlehem.png) | ![Act 2 3D Spiral Christmas Tree Drone Formation with Emerald and Gold Synced Fountain Lighting](docs/screenshots/courtyard-christmas-tree.png) |

#### Drone Show Videos (recorded from the live exhibit)

| Oak Doors → Courtyard → Drone Launch (17 s) | Four Drone Acts over the Fountain (25 s) |
| :---: | :---: |
| [![Walking through the opening oak doors into the snowy courtyard as 1,600 drones lift off and form the Star of Bethlehem](docs/videos/courtyard-launch.gif)](docs/videos/courtyard-launch.mp4) | [![Drones morphing from the Star of Bethlehem to a Christmas tree, Templar cross, the Theophany figure and NOËL above the fountain](docs/videos/drone-show-acts.gif)](docs/videos/drone-show-acts.mp4) |
| *The oak doors swing open, the visitor walks out into the snow, and the swarm lifts off.* | *Star of Bethlehem → 3D Christmas Tree → Templar Cross Pattée → The Theophany Figure → NOËL, with the fountain lighting following each act.* |

Click either preview for the full-quality 1280×720 MP4 ([`courtyard-launch.mp4`](docs/videos/courtyard-launch.mp4), [`drone-show-acts.mp4`](docs/videos/drone-show-acts.mp4)). The clips are silent and were rendered frame-by-frame from the real WebGL scene (not screen-recorded) using the built-in `?capture=1` mode, which uses a fixed clock and hides the interface so recordings are smooth and repeatable regardless of machine speed.

### 6. Spatial Cathedral Audio & Courtyard Sound Blend ([`js/audio.js`](js/audio.js))
- **Built-In Templar-Style Plainchant:** Zero-dependency Web Audio synthesizer performing two original modal chant movements (**D Dorian Processional** and **A Phrygian Vespers**) with warm glottal vocal filtering, parallel organum, bass drone, and stereo cathedral reverb—plus synthesized inharmonic bronze cathedral bells.
- **Courtyard Acoustics & Sound Blend (v1.0.5):**
  - **Split Reverbs & Glue Compression:** The 6.8 s cathedral reverb stays dedicated to the indoor chant (and dries out smoothly outdoors), while narration, act chimes, and the drone swarm share a shorter 1.9 s stone-room / open-air reverb. A gentle master `DynamicsCompressorNode` glues all layers without clipping.
  - **Directional Fountain & Winter Breeze:** Fountain water uses distance-based air absorption (`BiquadFilterNode`) and live stereo panning (`StereoPannerNode`) toward the basin relative to head yaw, centering cleanly as you approach the rim, blended with a soft LFO-modulated winter breeze.
  - **Keyed Drone Show Audio:** Launching the 1,600-drone swarm fades in a soft D-rooted harmonic hum (matching the D Dorian chant) that leaks through the open oak doors like the fountain, paired with D-pentatonic bell chimes on each act transition.
  - **Asymmetric Ducking & Rebalanced Mix:** Narration ducks the chant (~8 dB) while letting fountain and breeze stay present (~2.5 dB) with fast attack and slow musical release, keeping narration clearly above the bed without swamping the ambience.
  - A real-time `AnalyserNode` drives subtle audio-reactive breathing across the centerpiece light pillars, etched contours, and fountain jet.
- **Custom Hymn MP3 Support:** Click **Load MP3** in the top-right toolbar to play any local audio recording directly through the cathedral acoustics, or place a file at `assets/hymn.mp3` and set `"customHymn": "assets/hymn.mp3"` in [`assets/audio-config.json`](assets/audio-config.json).

### 7. Guide "Lux", Pre-Recorded Neural Narration, Guided Tour & WebXR Controls ([`js/docent.js`](js/docent.js), [`js/xrControls.js`](js/xrControls.js), [`js/main.js`](js/main.js))
- **Pre-Recorded Studio MP3 Narration:** All 20 Lux narration lines (6 main stations, 10 embossed bronze medallions, and 4 interactive cues) are pre-rendered as 128 kbps MP3 files in [`assets/docent/`](assets/docent/manifest.json) using **Kokoro-82M** (Apache 2.0, voice `af_heart`) and routed through the Web Audio cathedral bus (gentle cathedral reverb, automatic choir ducking, and reliable WebXR headset playback), with seamless fallback to browser `speechSynthesis`.
- **Lux Companion:** Luminous orb with Web Speech narration and crisp captions (positioned cleanly above `VRButton` on desktop and floating below eye-line in WebXR).
- **Cinematic Guided Tour (`T`):** Smooth 70-second spline walkthrough gliding through the nave, circling the centerpiece, toggling Prismatic Crystal light, showcasing a beveled ornament close-up, passing through the opening oak doors, and tilting skyward for the drone launch. Any movement key or VR stick input immediately hands back free-roam control.
- **Desktop & VR Performance:** Desktop uses `RoomEnvironment` PMREM reflections + selective `UnrealBloomPass` + soft spotlight shadows; entering a WebXR headset session automatically bypasses desktop screen-space post-processing for smooth stereo frame rates and activates the **parabolic teleport arc** and bronze **Left-Wrist Command Deck**.

---

## Controls & Shortcuts

| Input | Action |
|---|---|
| `W A S D` / Arrow Keys (+ `Shift` to run) | Walk / turn inspected ornament |
| Mouse (Pointer Lock or Click-and-Drag) | Look around |
| `Click` (or VR Trigger) | Inspect tree ornaments, read bronze medallions, cycle centerpiece light mode, or sit on courtyard benches |
| `T` | Start / stop 70-second Cinematic Guided Tour |
| `L` | Cycle Centerpiece Illumination (*Cathedral Warm* / *Prismatic Crystal* / *11:11 Resonance*) |
| `F` / `E` | Jump to Fountain Courtyard / Entrance |
| `1–8` / `Space` | Jump to Drone Act 1–8 / Relaunch drone swarm |
| `H` / `M` / `P` / `Esc` | Ask Lux / Mute audio / Toggle live FPS & draw-call stats / Close inspector or stand up |
| `Tab` / ☰ button | Open the **Theophany Menu** (etched-glass menu, see below) |
| `N` | Pause / resume Lux narration |
| **WebXR (Quest Touch)** | See the controller scheme below |

---

## Theophany Menu, Browser Tablet & Natural XR Controls (v1.0.4)

![Theophany Menu](docs/screenshots/theophany-menu.jpg)

The **Theophany Menu** is a floating etched-glass panel whose bezel is composited from the Theophany line art. It opens with **Y** (or left-stick click) in VR, `Tab` or the **Theophany Menu** toolbar button on desktop, and offers Guided Tour, Centerpiece / Trees / Fountain jumps, drone acts, light mode, mute, Lux controls (ask / pause / replay / skip), comfort settings, a controller legend, and the **Browser**.

| Control | Quest Touch action |
|---|---|
| Left stick | Walk (smooth, 1.8 m/s; teleport mode available in the menu) |
| Right stick | 30° snap turn (smooth turn available) |
| Either stick forward → release | Teleport arc: aim, release to go, pull back to cancel |
| Trigger | Select / click |
| Grip | Grab and move the menu or tablet |
| **Y** / left-stick click | Theophany Menu |
| **B** | Back (ornament → tablet → menu → stand up) |
| **X** | Pause / resume narration |
| **A** | Ask Lux |
| Stick while pointing at tablet | Scroll |

Comfort: laser hit-dot with hover glow and haptic ticks, tunnel vignette while moving, blink-to-stop (fade, then reposition) for the guided tour in VR, and a first-run controller legend. Settings persist in `localStorage`.

### Browser tablet for goodfaith.church/post

| List | Article |
|---|---|
| ![Tablet list](docs/screenshots/browser-tablet-list.jpg) | ![Tablet article](docs/screenshots/browser-tablet-article.jpg) |

> **Honest scope:** WebGL/WebXR cannot embed a live website (cross-origin pixels are not readable, and DOM overlays are unavailable in immersive VR). The tablet is therefore a *synced reader*: it renders a snapshot of the blog (`data/posts.json` + `assets/posts/`) refreshed every 6 hours by the Pages workflow via `tools/sync_goodfaith.mjs`. **Open full site** ends the VR session and opens `https://goodfaith.church/post/` in the headset browser. Only `goodfaith.church` over https is ever opened.
>
> Live mode (`?live=1`) fetches `/post/index.xml` directly if the site ever sends CORS headers, e.g. on Netlify: `/post/*` → `Access-Control-Allow-Origin: https://jasonsprouse.github.io`.

```powershell
cd tools; npm install
node sync_goodfaith.mjs --check   # verify feed + article parsing
node sync_goodfaith.mjs --seed    # refresh the committed snapshot
node --test tests/input.mapping.test.mjs tests/ui.layout.test.mjs tests/posts.parse.test.mjs   # from repo root
node tools/qa_ui.mjs out          # headless screenshots of menu / tablet / legend
node tools/qa_audio.mjs           # measure peak & RMS levels across hall / doorway / courtyard scenarios
```

---

## Performance Architecture & Verification Summary

- **Draw-Call & Lighting Optimization:** Static hall bays, arches, bronze trim, distant courtyard horizon, lantern hardware, wrapped gifts, and tree tiers are merged/instanced, cutting total draw calls from ~1,800+ down to **33–61 calls** (`61` in the full courtyard with half-res bloom, `33` in Balanced mode) and consolidating **21 real-time `PointLight`s down to 4** (supplemented by zero-cost additive lantern ground-pool decals and glow sprites).
- **100% GPU Particle & Choreography Shaders:** All `1,600` drones, `3,200` parabolic fountain droplets, `2,400` falling snowflakes, `1,652` twinkling fairy bulbs, `420` hall dust motes, and `10` flickering candle flames run in custom GLSL vertex shaders with zero per-frame JS loops or buffer uploads.
- **Shadow Caching, Zone Culling & WebXR Tuning:** Static shadow maps render once on startup and refresh only while the oak doors swing; the outdoor courtyard and outdoor trees auto-cull behind closed doors; desktop bloom runs at half resolution with an adaptive FPS governor; WebXR sessions automatically enable fixed foveated rendering (`setFoveation(1)`). Press `P` (or add `?perf=1`) to inspect live FPS, frame time, draw calls, triangles, and light count.
- **Syntax Validation:** All 9 ES modules (`audio.js`, `courtyard.js`, `docent.js`, `drones.js`, `hall.js`, `main.js`, `textures.js`, `trees.js`, `xrControls.js`) verified cleanly with `node --check`.
- **Browser Visual QA:** Inspected across entry overlay, vaulted hall, centerpiece (Warm & Prismatic modes), instanced perimeter tree, 3D ornament inspector, opening oak doors, and multiple courtyard drone acts with **0 JavaScript console errors** and **0 failed/404 network requests**.

---

## Running Locally

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8093
# Open http://localhost:8093/
```

*(Any static web server works—no build step or npm install required. WebXR headsets require HTTPS, provided automatically by GitHub Pages.)*

## Repository Structure

```text
├── index.html                  # Landing UI, HUD toolbar & Three.js 0.160 import map
├── css/style.css               # Museum-gold & obsidian UI styling
├── serve.ps1                   # Zero-dependency PowerShell static dev server
├── assets/
│   ├── audio-config.json       # Optional custom MP3 audio configuration
│   ├── exhibit-concept.jpg     # Source concept art (vaulted gallery centerpiece)
│   ├── ornaments-photo.jpg     # Source photo (etched beveled diamond ornaments)
│   └── theophany-lineart.jpg   # Clean line-art trace used on glass, ornaments & drones
├── docs/screenshots/           # Verified live v2 WebXR renders
└── js/
    ├── textures.js             # Procedural PBR diffuse/bump/roughness & medallion library
    ├── hall.js                 # Groin-vaulted hall, centerpiece shader & animated oak doors
    ├── trees.js                # 20 scalloped evergreens & 3D ornament inspector
    ├── courtyard.js            # Snowfall, wet pavers, skyline, benches & GLSL ripple fountain
    ├── drones.js               # 1,600-drone volumetric 3D choreographed show
    ├── audio.js                # Modal plainchant, bronze bells, FFT & spatial courtyard audio
    ├── docent.js               # Lux guide companion & 70-second Cinematic Guided Tour
    ├── xrControls.js           # Desktop, touch & WebXR input (router-driven), comfort, panels
    ├── xrInput.js              # Pure controller-to-intent mapping (unit tested)
    ├── etchedGlass.js          # Etched-glass panel with Theophany line-art bezel
    ├── theophanyMenu.js        # Floating Theophany Menu
    ├── tablet.js · posts.js    # goodfaith.church reader tablet + snapshot/feed loader
    ├── legend.js · layout.js   # Controller legend, text layout helpers
    └── main.js                 # Scene orchestrator, PMREM, desktop bloom & XR pipeline
```
