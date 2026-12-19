// Remakes the still pictures of the 3D objects from the live scenes.
// Run from the project root: node scratch/stills/make-stills.mjs [names...]
// If a dev server is already running, pass it: DEV_URL=http://localhost:4391 node ...
// It starts `astro dev`, opens / in headless Chrome with a real GPU, waits for every object to
// settle, then calls the dev-only hooks from src/scripts/objects/still.ts. It writes
// src/assets/objects/stills/<name>.png and the boxes in src/data/desk-stills.json.
// For another page, set STILLS_PATH (e.g. /test/desk) with STILLS_OUT and STILLS_JSON.
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';

const NAMES = ['coffee-mug', 'music-player', 'id-card', 'figma-badge'];
const only = process.argv.slice(2);
const names = only.length ? only : NAMES;
const RATIO = 2;
const DEV_PORT = 4398;
const PAGE = process.env.STILLS_PATH || '/';
const outDir = process.env.STILLS_OUT || 'src/assets/objects/stills';
const jsonPath = process.env.STILLS_JSON || 'src/data/desk-stills.json';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Astro allows one dev server per project. Use the running one if there is one, and leave it running.
const BASE = process.env.DEV_URL || `http://localhost:${DEV_PORT}`;
const dev = process.env.DEV_URL ? null : spawn('npx', ['astro', 'dev', '--port', String(DEV_PORT)], { stdio: 'ignore', detached: true });
const cdpPort = 9333 + Math.floor(Math.random() * 500);
const chrome = spawn('chromium', ['--headless=new', `--remote-debugging-port=${cdpPort}`, '--use-gl=angle', '--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--window-size=1920,1080', `--user-data-dir=/tmp/stills-${cdpPort}`, 'about:blank'], { stdio: 'ignore' });
const stop = () => { chrome.kill(); if (dev) try { process.kill(-dev.pid); } catch {} };

try {
  for (let i = 0; i < 100; i++) { try { await fetch(`${BASE}/`); break; } catch { await sleep(300); } }
  let ws;
  for (let i = 0; i < 50; i++) { try { const t = (await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json()).find((x) => x.type === 'page'); ws = new WebSocket(t.webSocketDebuggerUrl); break; } catch { await sleep(200); } }
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result?.result?.value; };
  await send('Page.enable');
  await send('Page.navigate', { url: `${BASE}${PAGE}` });
  // The objects stay as their pictures until a mouse comes near one (desk-objects.ts), so the
  // mouse visits each picture until every object is live. Dev mode compiles on the first request,
  // so give it time.
  const mouse = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    const have = await ev(`${JSON.stringify(names)}.every((n) => n in (window.deskStills || {}))`).catch(() => false);
    if (have) break;
    const spots = await ev(`[...document.querySelectorAll('[data-still]')].map((s) => { const r = s.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })`).catch(() => []);
    for (const [x, y] of spots ?? []) await mouse(x, y);
  }
  // Take the mouse off the objects so none leans towards it, then let the opening finish and the
  // strap fall asleep.
  await mouse(2, 2);
  await sleep(5000);
  const boxes = existsSync(jsonPath) ? JSON.parse(readFileSync(jsonPath, 'utf8')) : {};
  mkdirSync(outDir, { recursive: true });
  // Every picture is taken before any is saved: saving one into src/ makes the dev server reload
  // the page, which takes the other objects' hooks with it.
  const shots = [];
  for (const name of names) {
    const shot = await ev(`window.deskStills[${JSON.stringify(name)}](${RATIO})`);
    if (!shot) throw new Error(`No still hook for ${name}`);
    shots.push([name, shot]);
  }
  for (const [name, shot] of shots) {
    const file = `${outDir}/${name}.png`;
    writeFileSync(file, Buffer.from(shot.png.split(',')[1], 'base64'));
    // The live canvas keeps spare room round the object. The picture doesn't need it, so it's
    // trimmed to what's drawn, with a few pixels kept for the soft shadow's edge, and the box moved to match.
    const [W] = execFileSync('magick', ['identify', '-format', '%w %h', file]).toString().split(' ').map(Number);
    const perRem = W / shot.box.w;
    const pad = 4;
    const [tw, th, tx, ty] = execFileSync('magick', [file, '-alpha', 'extract', '-threshold', '0', '-trim', '-format', '%w %h %X %Y', 'info:']).toString().trim().split(' ').map((v) => parseInt(v, 10));
    const x = Math.max(0, tx - pad), y = Math.max(0, ty - pad);
    const w = Math.min(W - x, tw + pad * 2), h = Math.min(Math.round(shot.box.h * perRem) - y, th + pad * 2);
    execFileSync('magick', [file, '-crop', `${w}x${h}+${x}+${y}`, '+repage', '-strip', file]);
    const r = (v) => Math.round(v * 1e4) / 1e4;
    boxes[name] = { x: r(shot.box.x + x / perRem), y: r(shot.box.y + y / perRem), w: r(w / perRem), h: r(h / perRem) };
    shot.box = boxes[name];
    console.log(name, JSON.stringify(shot.box));
  }
  writeFileSync(jsonPath, JSON.stringify(boxes, null, 2) + '\n');
} finally {
  stop();
}
process.exit(0);
