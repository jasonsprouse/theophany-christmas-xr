# The Physics of Theophany: Christmas XR Exhibit (v2)

**Live (`main`):** https://jasonsprouse.github.io/theophany-christmas-xr/ · **Development branch:** `dev`

A WebXR / VR and desktop 3D exhibition built with Three.js 0.160 (matching the static architecture of `physics-of-theophany-xr` and `gfp-investor-xr`) from the exhibit concept image and etched-glass ornament photograph.

## What's Inside (v2)

| Area | Highlights |
|---|---|
| **Vaulted Crypt Hall** (`js/hall.js`, `js/textures.js`) | Procedural PBR limestone masonry (diffuse, bump, roughness), polished flagstone floor, ribbed arches with bronze keystones, flickering wrought-iron wall sconces, floating golden dust motes, and framed gallery prints on the entrance wall. |
| **Centerpiece Sculpture** (`js/hall.js`) | Two-tier mahogany plinth with brass trim, **10 clickable embossed bronze medallions**, a tilted museum lectern plaque (*11:11 · The Physics of Theophany · Miracles of the Holy Spirit · Divine Providence*), **4 backlit filigree alabaster pillars**, and a crystal glass pane with a custom GLSL contour energy shader (`L` or click to switch **Cathedral Warm**, **Prismatic Crystal**, and **11:11 Resonance**). |
| **Animated Oak Cathedral Doors** (`js/hall.js`) | Arched oak double doors with wrought-iron straps, brass pull rings, and Cross Pattée emblems that swing open automatically on approach, tolling a bronze bell and launching the courtyard drone show. |
| **Decorated Trees & 3D Ornament Inspector** (`js/trees.js`) | 20 multi-tiered scalloped evergreens (14 indoor alcoves with wrapped gifts + 6 frost-dusted courtyard trees) with spiral gold garlands, twinkling fairy bulbs, reflective baubles, and **3D beveled diamond etched glass ornaments**. Click or VR-trigger any ornament to examine a magnified 3D crystal view up close. |
| **Winter Courtyard & Synced Fountain** (`js/courtyard.js`) | Wet winter stone pavers, falling courtyard snow (strictly clipped outside the hall), moonlit sky with subtle winter aurora, rolling hills & abbey spires horizon, wrought-iron street lanterns, **clickable stone viewing benches**, and a 3-tier fountain with a GLSL rippling water shader whose lighting mirrors every drone act. |
| **1,600-Drone 3D Show** (`js/drones.js`) | Volumetric 3D formations cycling automatically (or jump with `1–8` / `Space` to relaunch): Star of Bethlehem → 3D Christmas Tree → Templar Cross Pattée → Crystal Diamond Ornament → The Theophany Figure → 9-String Celestial Harp → 11:11 Cathedral Monolith → NOËL Grand Finale. |
| **Spatial Cathedral Audio** (`js/audio.js`) | Zero-dependency Web Audio engine with two modal Templar-style plainchant movements (D Dorian & A Phrygian), cathedral reverb, synthesized bronze bells, distance-attenuated fountain water, winter breeze, real-time FFT reactivity, and a **Load MP3** toolbar button (plus `assets/audio-config.json`) for playing your own hymn recording. |
| **Guide "Lux", Guided Tour & WebXR** (`js/docent.js`, `js/xrControls.js`) | Luminous guide companion with Web Speech narration and non-overlapping captions, a 70-second **Cinematic Guided Tour (`T`)**, desktop click/drag + pointer-lock controls, and full WebXR support with a **parabolic teleport arc** and a **bronze Left-Wrist Command Deck**. |

## Running Locally

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8093
# Open http://localhost:8093/
```

**Controls:**
- `W A S D` / Arrows: walk · `Shift`: run · `Mouse` (pointer-lock or click-drag): look
- `Click`: inspect beveled ornaments, read bronze medallions, cycle centerpiece lighting, or sit on courtyard benches
- `T`: Cinematic Guided Tour · `L`: Light Mode · `F`: Fountain Courtyard · `E`: Entrance · `1–8`: Drone Acts · `Space`: Relaunch Drones · `H`: Ask Lux · `M`: Mute

**Deep Links:**
- `?spawn=exhibit&enter=1` — Centerpiece & tilted plaque close-up
- `?spawn=tree&enter=1` — Decorated perimeter tree
- `?spawn=door&enter=1` — Animated oak cathedral doors opening onto snow & fountain
- `?spawn=fountain&enter=1&act=1` — Fountain courtyard (`act=1..8`)
- `?tour=1&enter=1` — Launch directly into the Guided Tour
- `?quality=balanced` — Disable desktop bloom/shadows for lighter hardware

## Custom Hymn Audio
Click **Load MP3** in the top-right toolbar to play any local MP3/WAV immediately through the cathedral acoustic engine, or place a recording at `assets/hymn.mp3` and set `"customHymn": "assets/hymn.mp3"` in `assets/audio-config.json`.
