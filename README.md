# The Physics of Theophany: Christmas XR Exhibit

**Live:** https://jasonsprouse.github.io/theophany-christmas-xr/ · Fountain and drone show: https://jasonsprouse.github.io/theophany-christmas-xr/?spawn=fountain

A WebXR / VR exhibit (Three.js 0.160, same architecture as `physics-of-theophany-xr` and `gfp-investor-xr`) built from the exhibit concept image and the etched-glass ornament photo.

## What's inside

| Area | Contents |
|---|---|
| **Crypt hall** | Barrel-vaulted stone hall, columns and arches, warm uplighting (modeled on the concept image) |
| **Centerpiece** | Round wooden plinth with bronze inlays and the plaque *11:11 · The Physics of Theophany · Miracles of the Holy Spirit · Divine Providence*; four glowing lattice pillars; a glass pane showing the theophany line art, with animated light ribbons |
| **Perimeter trees** | 14 decorated trees with twinkling warm-white string lights, red/gold baubles, gold stars, and swaying **diamond glass ornaments etched with the theophany figure** (from your ornament photo) |
| **Entrance wall** | Framed copies of the concept image and the ornament photo |
| **Doorway → courtyard** | Arched door at the far end leads to a night courtyard with lamp posts, 6 more trees, and a three-tier **fountain** with particle water and color-cycling underwater lights |
| **Drone show** | 700 drones over the courtyard cycling: Star of Bethlehem → Christmas Tree → Templar Cross → 11:11 → **Theophany Figure** (sampled from the line art) → Glass Ornament → NOËL |
| **Music** | Templar-style plainchant: an original D-Dorian chant melody sung by a synthesized men's choir with parallel organum, a drone (ison), and cathedral reverb. It gets quieter and muffled as you walk outside. |
| **AI docent "Lux"** | A floating light guide that follows you and narrates each station (speech + captions; in-headset captions in VR) |

## Run it

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1            # http://localhost:8090
powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8093 # if 8090 is busy
```

Or deploy the folder as static files (GitHub Pages / Netlify / Vercel). VR headsets need HTTPS (GitHub Pages works).

**Controls:** WASD + mouse, Shift to run, `H` ask Lux, `F` jump to fountain, `E` back to entrance, `M` mute.
**VR:** left stick walks, right stick snap-turns, trigger asks Lux.
**Preview links:** `?spawn=tree`, `?spawn=door`, `?spawn=fountain`.

## Using a real hymn recording

Put an MP3 at `assets/hymn.mp3` and it will loop instead of the synthesized chant. Good choices are public-domain chant recordings, or your own recording of *Non nobis, Domine* or *Salve Regina* chant. Note that the well-known 1989 film arrangement of *Non nobis* is copyrighted.

## Files

- `js/world.js`: hall, centerpiece, trees, courtyard, fountain
- `js/drones.js`: drone show formations
- `js/hymn.js`: chant synthesizer and music loader
- `js/main.js`: movement (desktop, touch, VR), docent, stations
- `assets/`: line-art tracing, concept image, ornament photo
