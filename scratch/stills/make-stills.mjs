// Remakes the still pictures of the 3D objects from the live scenes.
// Run from the project root: node scratch/stills/make-stills.mjs [names...]
// If a dev server is already running, pass it: DEV_URL=http://localhost:4391 node ...
// It starts `astro dev`, opens each object's page in headless Chrome with a real GPU (/ for the
// home objects and /test/desk for the music player), waits for every object to settle, then calls
// the dev-only hooks from src/scripts/objects/still.ts. It writes
// src/assets/objects/stills/<name>.png and the boxes in src/data/desk-stills.json.
// For another page, set STILLS_PATH (e.g. /test/desk) with STILLS_OUT and STILLS_JSON.
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, existsSync, mkdirSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DEFAULT_PAGE = {
  'coffee-mug': '/',
  'id-card': '/',
  'figma-badge': '/',
  'music-player': '/test/desk',
};
const NAMES = Object.keys(DEFAULT_PAGE);
const only = process.argv.slice(2);
const names = only.length ? only : NAMES;
const RATIO = 2;
const DEV_PORT = 4398;
const FORCED_PAGE = process.env.STILLS_PATH || '';
const outDir = process.env.STILLS_OUT || 'src/assets/objects/stills';
const jsonPath = process.env.STILLS_JSON || 'src/data/desk-stills.json';
const CDP_TIMEOUT = 15_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Group requested objects by the page that mounts them so the home card keeps its home angle (28°)
// while the music player is captured from /test/desk.
const groups = new Map();
for (const name of names) {
  const page = FORCED_PAGE || DEFAULT_PAGE[name];
  if (!page) throw new Error(`Unknown object "${name}". Set STILLS_PATH to capture custom objects.`);
  if (!groups.has(page)) groups.set(page, []);
  groups.get(page).push(name);
}

// Astro allows one dev server per project. Use the running one if there is one, and leave it running.
const BASE = process.env.DEV_URL || `http://localhost:${DEV_PORT}`;
const dev = process.env.DEV_URL ? null : spawn('npx', ['astro', 'dev', '--port', String(DEV_PORT)], { stdio: 'ignore', detached: true });
const cdpPort = 9333 + Math.floor(Math.random() * 500);
const userDataDir = `/tmp/stills-${cdpPort}`;
const chrome = spawn(
  'chromium',
  [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    '--use-gl=angle',
    '--use-angle=gl',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--hide-scrollbars',
    '--window-size=1920,1080',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const stageDir = mkdtempSync(join(tmpdir(), 'stills-stage-'));
const stop = () => {
  chrome.kill();
  if (dev) try { process.kill(-dev.pid); } catch {}
  rmSync(stageDir, { recursive: true, force: true });
  rmSync(userDataDir, { recursive: true, force: true });
};

try {
  let serverReady = false;
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`${BASE}/`);
      serverReady = true;
      break;
    } catch {
      await sleep(300);
    }
  }
  if (!serverReady) throw new Error(`Dev server did not respond at ${BASE}`);

  let ws;
  for (let i = 0; i < 50; i++) {
    try {
      const t = (await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json()).find((x) => x.type === 'page');
      if (t?.webSocketDebuggerUrl) {
        ws = new WebSocket(t.webSocketDebuggerUrl);
        break;
      }
    } catch {}
    await sleep(200);
  }
  if (!ws) throw new Error(`Headless Chrome did not expose a DevTools target on port ${cdpPort}`);

  let id = 0;
  const pending = new Map();
  const rejectAll = (err) => {
    for (const { reject, timer } of pending.values()) {
      clearTimeout(timer);
      reject(err);
    }
    pending.clear();
  };
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out opening DevTools WebSocket')), CDP_TIMEOUT);
    ws.onopen = () => {
      clearTimeout(timer);
      resolve();
    };
    ws.onerror = () => {
      clearTimeout(timer);
      reject(new Error('DevTools WebSocket failed to connect'));
    };
  });
  ws.onerror = () => rejectAll(new Error('DevTools WebSocket error'));
  ws.onclose = () => rejectAll(new Error('DevTools WebSocket closed unexpectedly'));
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) {
      const { resolve, reject, timer } = pending.get(d.id);
      clearTimeout(timer);
      pending.delete(d.id);
      if (d.error) reject(new Error(d.error.message || JSON.stringify(d.error)));
      else resolve(d);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const i = ++id;
      const timer = setTimeout(() => {
        pending.delete(i);
        reject(new Error(`CDP request timed out: ${method}`));
      }, CDP_TIMEOUT);
      pending.set(i, { resolve, reject, timer });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value;
  };
  await send('Page.enable');
  const mouse = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });

  // Capture every requested picture before saving any file into src/: writing a PNG triggers an
  // Astro reload that clears the page's hooks.
  const shots = [];
  for (const [page, pageNames] of groups) {
    await send('Page.navigate', { url: `${BASE}${page}` });
    // Objects mount in the background after the opening or immediately on a reach (desk-objects.ts),
    // so moving the mouse across each still wakes them promptly while dev mode compiles.
    let missing = pageNames;
    for (let i = 0; i < 120; i++) {
      await sleep(500);
      missing = await ev(`${JSON.stringify(pageNames)}.filter((n) => !(n in (window.deskStills || {})))`).catch(() => pageNames);
      if (missing.length === 0) break;
      const spots = await ev(
        `[...document.querySelectorAll('[data-still]')].map((s) => { const r = s.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })`,
      ).catch(() => []);
      for (const [x, y] of spots ?? []) await mouse(x, y);
    }
    if (missing.length > 0) throw new Error(`Timed out waiting for still hooks on ${page}: ${missing.join(', ')}`);
    // Take the mouse off the objects so none leans towards it, then let the opening finish and the
    // strap fall asleep.
    await mouse(2, 2);
    await sleep(5000);
    for (const name of pageNames) {
      const shot = await ev(`window.deskStills[${JSON.stringify(name)}](${RATIO})`);
      if (!shot) throw new Error(`No still hook for ${name} on ${page}`);
      shots.push([name, shot]);
    }
  }

  // Crop and validate every PNG in a temporary directory first so an ImageMagick failure can never
  // leave half-updated assets or out-of-sync JSON in src/.
  const boxes = existsSync(jsonPath) ? JSON.parse(readFileSync(jsonPath, 'utf8')) : {};
  const staged = [];
  for (const [name, shot] of shots) {
    const stagedFile = join(stageDir, `${name}.png`);
    writeFileSync(stagedFile, Buffer.from(shot.png.split(',')[1], 'base64'));
    // The live canvas keeps spare room round the object. The picture doesn't need it, so it's
    // trimmed to what's drawn, with a few pixels kept for the soft shadow's edge, and the box moved to match.
    const [W] = execFileSync('magick', ['identify', '-format', '%w %h', stagedFile]).toString().split(' ').map(Number);
    const perRem = W / shot.box.w;
    const pad = 4;
    const [tw, th, tx, ty] = execFileSync('magick', [stagedFile, '-alpha', 'extract', '-threshold', '0', '-trim', '-format', '%w %h %X %Y', 'info:'])
      .toString()
      .trim()
      .split(' ')
      .map((v) => parseInt(v, 10));
    const x = Math.max(0, tx - pad);
    const y = Math.max(0, ty - pad);
    const w = Math.min(W - x, tw + pad * 2);
    const h = Math.min(Math.round(shot.box.h * perRem) - y, th + pad * 2);
    execFileSync('magick', [stagedFile, '-crop', `${w}x${h}+${x}+${y}`, '+repage', '-strip', stagedFile]);
    const r = (v) => Math.round(v * 1e4) / 1e4;
    boxes[name] = { x: r(shot.box.x + x / perRem), y: r(shot.box.y + y / perRem), w: r(w / perRem), h: r(h / perRem) };
    staged.push({ name, stagedFile, dest: join(outDir, `${name}.png`), box: boxes[name] });
  }

  mkdirSync(outDir, { recursive: true });
  const backups = [];
  try {
    for (const item of staged) {
      if (existsSync(item.dest)) {
        const backup = join(stageDir, `${item.name}.bak.png`);
        copyFileSync(item.dest, backup);
        backups.push([backup, item.dest]);
      }
      copyFileSync(item.stagedFile, item.dest);
      console.log(item.name, JSON.stringify(item.box));
    }
    writeFileSync(jsonPath, JSON.stringify(boxes, null, 2) + '\n');
  } catch (err) {
    for (const [backup, dest] of backups) copyFileSync(backup, dest);
    throw err;
  }
} finally {
  stop();
}
process.exit(0);
