// Renders the animated logo SVGs (tools/logo/scene.mjs → media/logo/anim) to video files an editor can import:
// opaque clips as H.264 MP4, the transparent logo animation as ProRes 4444 MOV with alpha, stills as PNG.
// Frames come from headless Chrome: the SVG's SMIL timeline is paused and set to each frame's time exactly, so the
// output is frame-accurate and the loops close seamlessly. Needs Chrome (or Edge) and ffmpeg on PATH.
// node tools/logo/render-video.mjs [size=1920] [fps=30] [only=name,name]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'media/logo/anim');
const OUT = path.join(ROOT, 'media/logo/video');
const SIZE = +(process.argv[2] ?? 1920);
const FPS = +(process.argv[3] ?? 30);
const ONLY = process.argv[4] ? new Set(process.argv[4].split(',')) : null;

// seconds; each clip ends exactly where the next one starts (bg-start → bg-loop, standard/gradual → loop)
const CLIPS = [
  { name: 'bg-loop', dur: 12 },
  { name: 'bg-start', dur: 12 },
  { name: 'standard', dur: 12 },
  { name: 'gradual', dur: 0.3 + 2.6 + 12 },
  { name: 'loop', dur: 12 },
  { name: 'logo-appear', dur: 3.5, alpha: true },
];
const STILLS = ['bg-empty', 'logo'];

fs.mkdirSync(OUT, { recursive: true });

for (const name of STILLS) {
  if (ONLY && !ONLY.has(name)) continue;
  const svg = fs.readFileSync(path.join(SRC, name + '.svg'), 'utf8');
  fs.writeFileSync(path.join(OUT, `${name}-${SIZE}.png`), new Resvg(svg, { fitTo: { mode: 'width', value: SIZE } }).render().asPng());
  console.log('still', name);
}

const browserPath = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((c) => c && fs.existsSync(c));
if (!browserPath) throw new Error('no Chrome or Edge found (set CHROME_PATH)');

const port = 9300 + Math.floor(Math.random() * 300);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'iconic-video-'));
const chrome = spawn(browserPath, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', ...(process.env.CHROME_FLAGS ? process.env.CHROME_FLAGS.split(' ') : ['--disable-gpu']), 'about:blank'], { stdio: 'ignore' });

async function targets() {
  for (let i = 0; i < 80; i++) {
    try { return await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  throw new Error('Chrome did not start');
}
const page = (await targets()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(m.error.message)) : resolve(m.result);
  }
});
const cdp = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => (await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;

await cdp('Emulation.setDeviceMetricsOverride', { width: SIZE, height: SIZE, deviceScaleFactor: 1, mobile: false });
await cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });

function ffmpeg(file, alpha) {
  const enc = alpha
    ? ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '16', '-vendor', 'apl0']
    : ['-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
  return spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    ...enc, '-r', String(FPS), file], { stdio: ['pipe', 'inherit', 'inherit'] });
}

for (const clip of CLIPS) {
  if (ONLY && !ONLY.has(clip.name)) continue;
  const svg = fs.readFileSync(path.join(SRC, clip.name + '.svg'), 'utf8');
  await evaluate(`(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.cssText = 'margin:0;overflow:hidden;background:transparent';
    document.body.innerHTML = ${JSON.stringify(svg)};
    const s = document.querySelector('svg');
    s.setAttribute('width', ${SIZE}); s.setAttribute('height', ${SIZE}); s.style.display = 'block';
    s.pauseAnimations(); s.setCurrentTime(0);
    return true;
  })()`);
  const frames = Math.round(clip.dur * FPS);
  const file = path.join(OUT, `${clip.name}-${SIZE}.${clip.alpha ? 'mov' : 'mp4'}`);
  const ff = ffmpeg(file, clip.alpha);
  const done = new Promise((r) => ff.on('close', r));
  const t0 = Date.now();
  for (let i = 0; i < frames; i++) {
    await evaluate(`document.querySelector('svg').setCurrentTime(${i / FPS})`);
    const a = Date.now();
    const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, optimizeForSpeed: true });
    const b = Date.now();
    if (!ff.stdin.write(Buffer.from(shot.data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
    if (process.env.TIMING && i < 5) console.log('shot', b - a, 'ms; write', Date.now() - b, 'ms');
    if (i % 60 === 0) process.stdout.write(`\r${clip.name} ${i}/${frames}`);
  }
  ff.stdin.end();
  const code = await done;
  console.log(`\r${clip.name} ${frames} frames, ${((Date.now() - t0) / 1000).toFixed(0)} s → ${path.relative(ROOT, file)}${code ? ' (ffmpeg failed: ' + code + ')' : ''}`);
}

ws.close();
chrome.kill();
