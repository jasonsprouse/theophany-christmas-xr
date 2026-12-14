// Visual QA for the Theophany Menu / Browser tablet / legend: renders each UI state headlessly and saves PNGs.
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
const settle = async (n = 4) => {
  await page.evaluate((n) => { const c = window.__EXHIBIT__.capture; for (let i = 0; i < n; i++) c.step(1 / 30); }, n);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};
const shot = async (name) => { await settle(); await page.screenshot({ path: path.join(OUT, name + '.png') }); console.log('shot', name); };
const E = (fn, ...a) => page.evaluate(fn, ...a);
await E(() => window.__EXHIBIT__.capture.setPose(0, 1.65, 6.5, 0, 0)); await settle(3);
await shot('00_hall');
await E(() => window.__EXHIBIT__.capture.openMenu()); await shot('01_menu');
await E(() => window.__EXHIBIT__.capture.hideUI()); await E(() => window.__EXHIBIT__.capture.openTablet()); await new Promise((r) => setTimeout(r, 1500)); await shot('02_tablet_list');
await E(() => window.__EXHIBIT__.capture.scrollTablet(260)); await shot('03_tablet_list_scrolled');
await E(() => window.__EXHIBIT__.capture.openTablet(0)); await shot('04_tablet_article');
await E(() => window.__EXHIBIT__.capture.hideUI()); await E(() => window.__EXHIBIT__.capture.showLegend()); await shot('05_legend');
console.log('stats', JSON.stringify(await E(() => window.__EXHIBIT__.getStats())));
await browser.close(); server.close();
console.log('console errors:', errors);