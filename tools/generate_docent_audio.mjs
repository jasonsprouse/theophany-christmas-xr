#!/usr/bin/env node
/**
 * Generate studio pre-recorded Docent Lux MP3 narration clips locally on CPU
 * using Kokoro-82M (Apache 2.0, zero API keys required) + ffmpeg-static.
 *
 * Install dependencies in a scratch folder or locally:
 *   npm install kokoro-js ffmpeg-static
 *
 * Usage:
 *   node tools/generate_docent_audio.mjs              # default voice: af_heart (Grade-A warm narrator)
 *   node tools/generate_docent_audio.mjs bf_emma      # British female museum docent
 *   node tools/generate_docent_audio.mjs bm_george    # distinguished British male narrator
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { KokoroTTS } from 'kokoro-js';
import ffmpegPath from 'ffmpeg-static';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'assets', 'docent');
const TMP_DIR = path.join(OUT_DIR, '_tmp_wav');

const VOICE = process.argv[2] || 'af_heart';
const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';

const LINES = {
  welcome: "Welcome to The Physics of Theophany Christmas Exhibit. I'm Lux, your guide. Take your time exploring the vaulted hall, click any embossed medallion or hanging glass ornament for a closer look, or press T for a guided tour.",
  exhibit: "Before you stands the central crystal pane, etched with the flowing line-art contours of The Miracles of the Holy Spirit, photographs taken through the curved acrylic of the Dallas World Aquarium on September nineteenth, two thousand five, framed between four backlit filigree pillars. Press L or click the glass to shift its illumination.",
  trees: "Each perimeter evergreen carries beveled diamond crystal ornaments etched with the same figure. Click any hanging diamond ornament to examine it up close.",
  ornament: "Here is the beveled crystal ornament up close. Move the arrow keys or drag to turn it, and click anywhere or press Escape to return it to the tree.",
  door: "The great oak doors open onto the winter courtyard. Step outside into the snowfall and look skyward as the drone show lifts off above the fountain.",
  fountain: "Welcome to the fountain courtyard. Sixteen hundred drones are dancing overhead while the illuminated fountain mirrors each act's palette. Click a stone bench to sit back and enjoy the show, or press one through eight to jump to any formation.",

  medallion_0: "Medallion One, First Light. The warm luminance of the four alabaster pillars echoes candlelight reflected across vaulted stone.",
  medallion_1: "Medallion Two, Curved Optics. Light bending through thick curved glass creates layered caustic contours, inspiring the exhibit silhouette.",
  medallion_2: "Medallion Three, Still Waters. The courtyard fountain mirrors the night sky and shifts color in rhythm with the drones overhead.",
  medallion_3: "Medallion Four, The Four Pillars. Four filigree light columns frame the central glass pane, balancing warm gilded stone with cool etched crystal.",
  medallion_4: "Medallion Five, Cross Pattee. A medieval architectural motif echoing the modal plainchant singing through the vaulted hall.",
  medallion_5: "Medallion Six, Star of Bethlehem. The opening formation of the courtyard drone show, rising above the illuminated fountain.",
  medallion_6: "Medallion Seven, Celestial Harp. Representing harmony between architecture, choral resonance, and choreographed motion.",
  medallion_7: "Medallion Eight, Etched Crystal. Inspired by the diamond glass Christmas ornaments hanging along every perimeter evergreen.",
  medallion_8: "Medallion Nine, Eleven Eleven. The emblem engraved at the crest of the exhibit plaque, mirrored in bronze and sky.",
  medallion_9: "Medallion Ten, Winter Sanctuary. A seasonal gathering place pairing quiet contemplative art indoors with festive celebration outside.",

  bench: "Seated at the courtyard fountain. Enjoy the drone show overhead, or press W to stand up.",
  light_warm: "Illumination shifted to Cathedral Warm.",
  light_prism: "Illumination shifted to Prismatic Crystal.",
  light_resonance: "Illumination shifted to Eleven Eleven Resonance.",
};

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(TMP_DIR, { recursive: true });

  console.log(`Loading ${MODEL_ID} (q8 CPU)...`);
  const tts = await KokoroTTS.from_pretrained(MODEL_ID, { dtype: 'q8', device: 'cpu' });
  console.log(`Generating ${Object.keys(LINES).length} MP3 clips with voice "${VOICE}"...`);

  const manifest = { model: 'Kokoro-82M (Apache 2.0)', voice: VOICE, format: 'mp3', clips: {} };
  for (const [key, text] of Object.entries(LINES)) {
    const audio = await tts.generate(text, { voice: VOICE, speed: 0.94 });
    const wavPath = path.join(TMP_DIR, `${key}.wav`);
    const mp3Path = path.join(OUT_DIR, `${key}.mp3`);
    await audio.save(wavPath);
    execFileSync(ffmpegPath, [
      '-y', '-loglevel', 'error', '-i', wavPath,
      '-af', 'highpass=f=75,dynaudnorm=f=150:g=11:p=0.92',
      '-ac', '1', '-ar', '24000', '-b:a', '128k', mp3Path,
    ]);
    manifest.clips[key] = `assets/docent/${key}.mp3`;
    console.log(`  [${key}] ${key}.mp3 (${(fs.statSync(mp3Path).size / 1024).toFixed(1)} KB)`);
  }

  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  console.log('Done!');
}

main().catch((err) => { console.error(err); process.exit(1); });
