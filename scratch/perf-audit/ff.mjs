// Audit-only measuring script from the 2026-12-03 audit (notes/perf-audit.md). Serve a build (npx astro preview, or python3 -m http.server -d dist) and pass its URL.
// Audit-only: Firefox screenshot via WebDriver BiDi. node ff.mjs <url> <out.png> <w> <h> [waitMs] [js]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
const [url, out, W = 1440, H = 900, wait = 9000, js = ''] = process.argv.slice(2);
const port = 9200 + Math.floor(Math.random() * 90);
const prof = `/tmp/perf-audit-ffprof-${port}`; mkdirSync(prof, { recursive: true });
const ff = spawn('firefox', ['--headless', '--no-remote', '--profile', prof, `--remote-debugging-port=${port}`, `--width=${W}`, `--height=${H}`], { stdio: 'ignore' });
process.on('exit', () => { ff.kill('SIGKILL'); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws; for (let i = 0; i < 60 && !ws; i++) { await sleep(300); try { const w = new WebSocket(`ws://127.0.0.1:${port}/session`); await new Promise((r, j) => { w.onopen = r; w.onerror = j; }); ws = w; } catch {} }
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('session.new', { capabilities: {} });
const tree = await send('browsingContext.getTree', {});
const ctx = tree.result.contexts[0].context;
await send('browsingContext.setViewport', { context: ctx, viewport: { width: +W, height: +H } });
await send('browsingContext.navigate', { context: ctx, url, wait: 'complete' });
await sleep(+wait);
if (process.env.HOLD) { const [x,y]=process.env.HOLD.split(",").map(Number); await send("input.performActions",{context:ctx,actions:[{type:"pointer",id:"m",parameters:{pointerType:"mouse"},actions:[{type:"pointerMove",x,y},{type:"pointerDown",button:0},{type:"pointerMove",x:x+15,y:y-10,duration:200},{type:"pointerMove",x:x+40,y:y-30,duration:300},{type:"pause",duration:800}]}]}); await sleep(800); }
if (js) { const r = await send('script.evaluate', { expression: js, target: { context: ctx }, awaitPromise: true }); console.log(JSON.stringify(r.result?.result ?? r)); await sleep(1500); }
const shot = await send('browsingContext.captureScreenshot', { context: ctx });
writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log('ok', out);
process.exit(0);
