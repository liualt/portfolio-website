// Drives the pan in headless Chromium and prints the sheet's position over time: a flick, a drag
// past the edge held still before letting go, and a mouse-wheel notch. Added 2026-12-03 to check
// the trial's pan physics (notes/perf-audit.md). Usage: node pan.mjs <url>
import { spawn } from 'node:child_process';
const [url] = process.argv.slice(2);
const port = 9700 + Math.floor(Math.random() * 90);
const chrome = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--user-data-dir=/tmp/perf-audit-p-${port}`, 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => chrome.kill('SIGKILL'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws; for (let i = 0; i < 50 && !ws; i++) { try { const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page'); ws = new WebSocket(t.webSocketDebuggerUrl); } catch { await sleep(200); } }
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const pos = async () => (await send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const m = new DOMMatrix(getComputedStyle(document.querySelector('[data-sheet]')).transform); return [Math.round(m.e), Math.round(m.f)]; })()` })).result.result.value;
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url }); await sleep(9000);
const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
const watch = async (label, ms = 1600, every = 100) => { const out = []; for (let t = 0; t <= ms; t += every) { out.push((await pos()).join(',')); await sleep(every); } console.log(label, out.join(' ')); };
// A spot of bare paper between the name and the work.
const sx = 720, sy = 820;
console.log('start', (await pos()).join(','));
// Flick left: 6 moves of 30 px, 8 ms apart.
await mouse('mousePressed', sx, sy); for (let i = 1; i <= 6; i++) { await sleep(8); await mouse('mouseMoved', sx - i * 30, sy); } await mouse('mouseReleased', sx - 180, sy);
await watch('flick');
// Drag down far past the top edge, hold 120 ms, let go.
await mouse('mousePressed', sx, 100); for (let i = 1; i <= 20; i++) { await sleep(10); await mouse('mouseMoved', sx, 100 + i * 60); } await sleep(120); await mouse('mouseReleased', sx, 1300);
const held = await pos(); await watch('edge (held at ' + held + ')', 1000);
// One wheel notch down.
await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: sx, y: sy, deltaX: 0, deltaY: 100 });
await watch('wheel', 400, 40);
process.exit(0);
