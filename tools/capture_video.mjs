// Deterministic offline recorder for the courtyard drone show videos in docs/videos/.
//
// Serves the exhibit from disk, drives it in ?capture=1 mode (fixed clock, scripted camera, no UI chrome),
// screenshots every frame with headless Chrome, then encodes an MP4 and a small GIF preview with ffmpeg.
//
//   cd tools && npm install
//   node capture_video.mjs courtyard-launch              # full render + encode (~3 min)
//   node capture_video.mjs drone-show-acts               # full render + encode (~4 min)
//   node capture_video.mjs courtyard-launch --limit 10   # smoke test, no encode
//   node capture_video.mjs courtyard-launch --shots 60,120,200   # fast-forward, screenshot only these frames
//
// Env: CHROME_PATH overrides the Chrome/Edge executable.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import ffmpegPath from 'ffmpeg-static';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT_VIDEOS = path.join(ROOT, 'docs', 'videos');
const THREE_DIR = path.join(HERE, 'node_modules', 'three');
const CHROME = process.env.CHROME_PATH || [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => fs.existsSync(p));
const W = 1280, H = 720, FPS = 24;

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x));
const lerp = (a, b, k) => a + (b - a) * k;

const VIDEOS = {
  // Walk through the oak doors -> courtyard -> look up as the drones launch and form the Star of Bethlehem
  'courtyard-launch': {
    seconds: 17,
    autoAdvance: true,
    pose(t) {
      const wk = ease((t - 0.4) / 7.6);
      return {
        x: 0, y: 1.65,
        z: lerp(-9.0, -23.4, wk),
        yaw: 0.16 * ease((t - 8.5) / 8.5),
        pitch: 0.04 + 0.21 * ease((t - 5.0) / 3.8) + 0.02 * ease((t - 9) / 7),
      };
    },
    events: [],
  },
  // Fixed courtyard vantage with a slow drift while the drones morph through four acts
  'drone-show-acts': {
    seconds: 25,
    autoAdvance: false,
    pose(t) {
      const k = (2 * Math.PI * t);
      return {
        x: 1.2 * Math.sin(k / 25), y: 1.65, z: -24.6 + 0.5 * Math.sin(k / 31),
        yaw: 0.08 * Math.sin(k / 17), pitch: 0.24 + 0.03 * Math.sin(k / 13),
      };
    },
    events: [
      { t: 0.0, act: 0, instant: true },   // Star of Bethlehem
      { t: 0.8, act: 1 },                  // 3D Christmas Tree
      { t: 6.8, act: 2 },                  // Templar Cross Pattee
      { t: 12.8, act: 4 },                 // The Theophany Figure
      { t: 18.8, act: 7 },                 // NOEL finale
    ],
  },
};

const args = process.argv.slice(2);
const name = args[0];
const opt = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const limit = opt('--limit') ? Number(opt('--limit')) : null;
const shots = opt('--shots') ? new Set(opt('--shots').split(',').map(Number)) : null;
if (!VIDEOS[name]) { console.error(`Usage: node capture_video.mjs <${Object.keys(VIDEOS).join('|')}> [--limit N] [--shots a,b,c]`); process.exit(2); }
if (!CHROME) { console.error('No Chrome/Edge found. Set CHROME_PATH.'); process.exit(2); }
const V = VIDEOS[name];

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.normalize(path.join(ROOT, p === '/' ? 'index.html' : p));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const framesDir = path.join(HERE, '.capture-frames', name);
fs.rmSync(framesDir, { recursive: true, force: true });
fs.mkdirSync(framesDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--enable-webgl', '--hide-scrollbars', '--mute-audio', '--disable-dev-shm-usage', `--window-size=${W},${H}`],
});
const page = await browser.newPage();
page.setDefaultTimeout(180000);

// Serve three.js from node_modules so the capture works offline and is deterministic
await page.setRequestInterception(true);
page.on('request', (req) => {
  const m = req.url().match(/^https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.160\.0\/(.+)$/);
  if (m) {
    const f = path.join(THREE_DIR, m[1]);
    if (fs.existsSync(f)) {
      return req.respond({ status: 200, contentType: 'text/javascript; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) });
    }
    return req.respond({ status: 404, body: 'not found' });
  }
  req.continue();
});
let errors = 0;
page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log('[page error]', m.text()); } });
page.on('pageerror', (e) => { errors++; console.log('[pageerror]', e.message); });

await page.goto(`http://127.0.0.1:${port}/index.html?capture=1&quality=high`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__EXHIBIT__ && window.__EXHIBIT__.capture && window.__EXHIBIT__.capture.actCount() === 8, { timeout: 120000 });
console.log(`Loaded exhibit on :${port} (acts ready).`);

const first = V.pose(0);
await page.evaluate((p, auto) => {
  const c = window.__EXHIBIT__.capture;
  c.setAutoAdvance(auto);
  c.setPose(p.x, p.y, p.z, p.yaw, p.pitch);
  for (let i = 0; i < 3; i++) c.step(0);     // warm shaders / first render
}, first, V.autoAdvance);
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

const total = Math.round(V.seconds * FPS);
const frames = limit ? Math.min(limit, total) : total;
const dt = 1 / FPS;
const pending = V.events.map((e) => ({ ...e, fired: false }));
const t0 = Date.now();
let written = 0;

for (let i = 0; i < frames; i++) {
  const t = i / FPS;
  const due = pending.filter((e) => !e.fired && t >= e.t);
  due.forEach((e) => { e.fired = true; });
  const p = V.pose(t);
  const wantShot = !shots || shots.has(i);
  await page.evaluate((p, due, dt, render) => {
    const c = window.__EXHIBIT__.capture;
    for (const e of due) c.setAct(e.act, !!e.instant);
    c.setPose(p.x, p.y, p.z, p.yaw, p.pitch);
    c.step(dt, !render);
  }, p, due, dt, wantShot);
  if (wantShot) {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const file = shots ? `shot_${String(i).padStart(5, '0')}.jpg` : `f_${String(written + 1).padStart(5, '0')}.jpg`;
    await page.screenshot({ path: path.join(framesDir, file), type: 'jpeg', quality: 92 });
    written++;
  }
  if (i % FPS === 0) {
    const el = (Date.now() - t0) / 1000;
    console.log(`frame ${i}/${frames}  t=${t.toFixed(1)}s  elapsed=${el.toFixed(0)}s  eta=${((el / Math.max(1, i)) * (frames - i)).toFixed(0)}s`);
  }
}

await browser.close();
server.close();
console.log(`Captured ${written} frame(s) in ${((Date.now() - t0) / 1000).toFixed(0)}s, console errors: ${errors}`);

if (!limit && !shots) {
  fs.mkdirSync(OUT_VIDEOS, { recursive: true });
  const mp4 = path.join(OUT_VIDEOS, `${name}.mp4`);
  const gif = path.join(OUT_VIDEOS, `${name}.gif`);
  const input = ['-framerate', String(FPS), '-i', path.join(framesDir, 'f_%05d.jpg')];
  execFileSync(ffmpegPath, ['-y', '-loglevel', 'error', ...input,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
  execFileSync(ffmpegPath, ['-y', '-loglevel', 'error', ...input,
    '-vf', 'fps=8,scale=448:-1:flags=lanczos,hqdn3d=4:3:8:6,split[s0][s1];[s0]palettegen=max_colors=48:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    gif]);
  const sz = (f) => (fs.statSync(f).size / 1048576).toFixed(2) + ' MB';
  console.log(`MP4 ${mp4} (${sz(mp4)})\nGIF ${gif} (${sz(gif)})`);
}
