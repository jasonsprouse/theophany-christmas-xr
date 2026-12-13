#!/usr/bin/env node
/**
 * Generate studio pre-recorded Docent Lux narration clips using Google Gemini 3.8 Flash TTS
 * via the official Interactions API (v1beta/interactions) with turn-level speech_metadata styling.
 *
 * Zero npm dependencies (uses Node 22 built-in fetch).
 *
 * Usage:
 *   $env:GEMINI_API_KEY = "your-key-from-aistudio.google.com"
 *   node tools/generate_docent_audio.mjs                       # generate all 20 clips (default voice: Sulafat)
 *   node tools/generate_docent_audio.mjs --voice Charon        # calm, authoritative lower male documentary voice
 *   node tools/generate_docent_audio.mjs --voice Vindemiatrix  # gentle, serene female voice
 *   node tools/generate_docent_audio.mjs --voice Kore          # clear, firm museum curator voice
 *   node tools/generate_docent_audio.mjs --sample              # generate 3 quick welcome samples to audition voices
 *   node tools/generate_docent_audio.mjs --list                # list all 20 narration keys offline
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'assets', 'docent');

const DEFAULT_MODEL = 'gemini-3.8-flash-tts';
const DEFAULT_VOICE = 'Sulafat'; // Warm studio voice; also try Charon (male), Vindemiatrix (gentle), Kore (clear)
const DEFAULT_STYLE = 'Calm, warm, reverent museum curator speaking gently in a quiet candlelit stone cathedral with measured, unhurried documentary pacing.';

const LINES = {
  // 6 Main Stations
  welcome: "Welcome to The Physics of Theophany Christmas Exhibit. I'm Lux, your guide. Take your time exploring the vaulted hall, click any embossed medallion or hanging glass ornament for a closer look, or press T for a guided tour.",
  exhibit: "Before you stands the central crystal pane, etched with the flowing line-art contours of The Miracles of the Holy Spirit — photographs taken through the curved acrylic of the Dallas World Aquarium on September 19, 2005 — framed between four backlit filigree pillars. Press L or click the glass to shift its illumination.",
  trees: "Each perimeter evergreen carries hand-style beveled diamond crystal ornaments etched with the same figure. Click any hanging diamond ornament to examine it up close.",
  ornament: "Here is the beveled crystal ornament up close. Move the arrow keys or drag to turn it, and click anywhere or press Escape to return it to the tree.",
  door: "The great oak doors open onto the winter courtyard. Step outside into the snowfall and look skyward as the drone show lifts off above the fountain.",
  fountain: "Welcome to the fountain courtyard. Sixteen hundred drones are dancing overhead while the illuminated fountain mirrors each act's palette. Click a stone bench to sit back and enjoy the show, or press 1 through 8 to jump to any formation.",

  // 10 Embossed Bronze Medallions (matches js/textures.js MEDALLION_LORE)
  medallion_0: "Medallion One, First Light: The warm luminance of the four alabaster pillars echoes candlelight reflected across vaulted stone.",
  medallion_1: "Medallion Two, Curved Optics: Light bending through thick curved glass creates layered caustic contours, inspiring the exhibit silhouette.",
  medallion_2: "Medallion Three, Still Waters: The courtyard fountain mirrors the night sky and shifts color in rhythm with the drones overhead.",
  medallion_3: "Medallion Four, The Four Pillars: Four filigree light columns frame the central glass pane, balancing warm gilded stone with cool etched crystal.",
  medallion_4: "Medallion Five, Cross Pattée: A medieval architectural motif echoing the modal plainchant singing through the vaulted hall.",
  medallion_5: "Medallion Six, Star of Bethlehem: The opening formation of the courtyard drone show, rising above the illuminated fountain.",
  medallion_6: "Medallion Seven, Celestial Harp: Representing harmony between architecture, choral resonance, and choreographed motion.",
  medallion_7: "Medallion Eight, Etched Crystal: Inspired by the diamond glass Christmas ornaments hanging along every perimeter evergreen.",
  medallion_8: "Medallion Nine, Eleven Eleven: The emblem engraved at the crest of the exhibit plaque, mirrored in bronze and sky.",
  medallion_9: "Medallion Ten, Winter Sanctuary: A seasonal gathering place pairing quiet contemplative art indoors with festive celebration outside.",

  // 4 Interactive Cues
  bench: "Seated at the courtyard fountain. Enjoy the drone show overhead, or press W to stand up.",
  light_warm: "Illumination shifted to Cathedral Warm.",
  light_prism: "Illumination shifted to Prismatic Crystal.",
  light_resonance: "Illumination shifted to Eleven Eleven Resonance.",
};

function parseArgs(argv) {
  const args = { voice: DEFAULT_VOICE, style: DEFAULT_STYLE, model: DEFAULT_MODEL, sample: false, list: false, only: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--voice' || a === '-v') args.voice = argv[++i];
    else if (a === '--style' || a === '-s') args.style = argv[++i];
    else if (a === '--model' || a === '-m') args.model = argv[++i];
    else if (a === '--only') args.only = argv[++i];
    else if (a === '--sample') args.sample = true;
    else if (a === '--list') args.list = true;
  }
  return args;
}

async function synthesizeClip({ apiKey, model, voice, style, text }) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      store: false,
      input: [{
        type: 'user_input',
        content: [{
          type: 'text',
          text,
          annotations: [{
            type: 'speech_metadata',
            style,
          }],
        }],
      }],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ voice }],
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini TTS API error (${res.status}): ${errText}`);
  }

  const json = await res.json();
  const steps = json.steps || [];
  let audioB64 = null;
  let mimeType = 'audio/wav';
  for (const step of steps) {
    if (step.type !== 'model_output') continue;
    for (const item of step.content || []) {
      if (item.type === 'audio' && item.data) {
        audioB64 = item.data;
        if (item.mime_type) mimeType = item.mime_type;
      }
    }
  }
  if (!audioB64) {
    throw new Error('No audio content returned in Gemini TTS interaction response.');
  }
  return { buffer: Buffer.from(audioB64, 'base64'), mimeType };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.list) {
    console.log(`Available Lux narration keys (${Object.keys(LINES).length}):`);
    for (const [k, v] of Object.entries(LINES)) {
      console.log(`  - ${k.padEnd(16)} ${v.slice(0, 74)}${v.length > 74 ? '...' : ''}`);
    }
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('Missing GEMINI_API_KEY environment variable.');
    console.error('Get a key at https://aistudio.google.com/apikey and run:');
    console.error('  $env:GEMINI_API_KEY = "YOUR_KEY"');
    console.error('  node tools/generate_docent_audio.mjs --voice Sulafat');
    process.exit(3);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  if (opts.sample) {
    const sampleDir = path.join(OUT_DIR, 'samples');
    fs.mkdirSync(sampleDir, { recursive: true });
    const auditionVoices = ['Sulafat', 'Charon', 'Vindemiatrix', 'Kore'];
    console.log(`Generating ${auditionVoices.length} voice audition samples in ${sampleDir}...`);
    for (const v of auditionVoices) {
      process.stdout.write(`  Synthesizing ${v}... `);
      const { buffer } = await synthesizeClip({
        apiKey, model: opts.model, voice: v, style: opts.style, text: LINES.welcome,
      });
      const outPath = path.join(sampleDir, `welcome_${v.toLowerCase()}.wav`);
      fs.writeFileSync(outPath, buffer);
      console.log(`saved (${(buffer.length / 1024).toFixed(0)} KB)`);
    }
    console.log('\nListen to assets/docent/samples/*.wav, then run:');
    console.log('  node tools/generate_docent_audio.mjs --voice <ChosenVoice>');
    return;
  }

  const manifestPath = path.join(OUT_DIR, 'manifest.json');
  let manifest = { model: opts.model, voice: opts.voice, style: opts.style, clips: {} };
  if (fs.existsSync(manifestPath)) {
    try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch (_) {}
  }
  manifest.model = opts.model;
  manifest.voice = opts.voice;
  manifest.style = opts.style;
  manifest.clips = manifest.clips || {};

  const entries = opts.only
    ? [[opts.only, LINES[opts.only]]].filter(([, v]) => Boolean(v))
    : Object.entries(LINES);

  if (!entries.length) {
    console.error(`Unknown clip key: ${opts.only}. Run with --list to see valid keys.`);
    process.exit(2);
  }

  console.log(`Generating ${entries.length} Lux clips with ${opts.model} (voice: ${opts.voice})...`);
  for (const [key, text] of entries) {
    process.stdout.write(`  [${key}] `);
    const { buffer, mimeType } = await synthesizeClip({
      apiKey, model: opts.model, voice: opts.voice, style: opts.style, text,
    });
    const ext = mimeType.includes('mpeg') ? 'mp3' : (mimeType.includes('ogg') ? 'ogg' : 'wav');
    const filename = `${key}.${ext}`;
    fs.writeFileSync(path.join(OUT_DIR, filename), buffer);
    manifest.clips[key] = `assets/docent/${filename}`;
    console.log(`${filename} (${(buffer.length / 1024).toFixed(0)} KB)`);
  }

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`\nDone! Updated ${manifestPath} (${Object.keys(manifest.clips).length} clips ready).`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
