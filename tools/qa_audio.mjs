// Audio QA: measures peak / RMS of the final mix in hall, doorway and courtyard scenarios (real-time headless Chrome).
//   node qa_ui.mjs <outDir>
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

const OUT = path.resolve(process.argv[2] || path.join(HERE, '.qa'));
fs.mkdirSync(OUT, { recursive: true });
const CHROME2 = CHROME;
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

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--enable-webgl', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage', `--window-size=${W},${H}`],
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

await page.goto(`http://127.0.0.1:${port}/index.html?capture=1`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__EXHIBIT__ && window.__EXHIBIT__.audio, { timeout: 60000 });
await page.evaluate(async () => { await window.__EXHIBIT__.audio.start(); });
await new Promise((r) => setTimeout(r, 3500));
const scenarios = [
  { name: 'hall (silent narration)', out: 0, door: 0, dist: 40, pan: 0, launched: false, voice: false },
  { name: 'hall + narration', out: 0, door: 0, dist: 40, pan: 0, launched: false, voice: true },
  { name: 'doorway (doors open)', out: 0.3, door: 1, dist: 22, pan: 0.2, launched: true, voice: false },
  { name: 'courtyard, show on', out: 1, door: 1, dist: 9, pan: -0.5, launched: true, voice: false },
  { name: 'courtyard, show on + narration', out: 1, door: 1, dist: 9, pan: -0.5, launched: true, voice: true },
  { name: 'at the fountain + act chime', out: 1, door: 1, dist: 2, pan: 0, launched: true, voice: false, chime: true },
];
const results = [];
for (const s of scenarios) {
  const r = await page.evaluate(async (s) => {
    const a = window.__EXHIBIT__.audio;
    if (s.voice) { a.playDocentClip('assets/docent/exhibit.mp3'); } else { a.stopDocentClip(); }
    if (s.chime) a.actChime(3);
    const t0 = performance.now(); let peak = 0, sum = 0, n = 0, maxLen = 0;
    const buf = new Float32Array(a.analyser.fftSize);
    while (performance.now() - t0 < (s.voice ? 3500 : 3000)) {
      a.updateSpatial(s.out, s.door, s.dist, s.pan, s.launched);
      await new Promise((r) => setTimeout(r, 40));
      if (performance.now() - t0 < 1500) continue; // let the smoothing settle
      a.analyser.getFloatTimeDomainData(buf);
      let sq = 0; for (const v of buf) { peak = Math.max(peak, Math.abs(v)); sq += v * v; }
      sum += sq / buf.length; n++;
    }
    a.stopDocentClip();
    return { peak, rmsDb: 10 * Math.log10(sum / Math.max(1, n) + 1e-12) };
  }, s);
  results.push({ scenario: s.name, peak: +r.peak.toFixed(3), rmsDb: +r.rmsDb.toFixed(1) });
}
console.table(results);
await browser.close(); server.close();
console.log('console errors:', errors);