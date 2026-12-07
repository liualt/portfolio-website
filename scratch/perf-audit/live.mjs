// Since 2026-12-03 the mug stays a still on phones, so on a phone only the card and badge are waited for.
// Audit-only measuring script from the 2026-12-03 audit (notes/perf-audit.md). Serve a build (npx astro preview, or python3 -m http.server -d dist) and pass its URL.
import { spawn } from 'node:child_process';
const [url, kind='phone'] = process.argv.slice(2);
const port = 9600 + Math.floor(Math.random() * 90);
const chrome = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--user-data-dir=/tmp/perf-audit-m-${port}`, 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => chrome.kill('SIGKILL'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws; for (let i = 0; i < 50 && !ws; i++) { try { const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page'); ws = new WebSocket(t.webSocketDebuggerUrl); } catch { await sleep(200); } }
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const phone = kind === 'phone';
await send('Performance.enable');
await send('Emulation.setDeviceMetricsOverride', { width: phone?412:1440, height: phone?780:900, deviceScaleFactor: phone?2.625:1, mobile: phone });
await send('Emulation.setCPUThrottlingRate', { rate: phone?4:1 });
await send('Page.navigate', { url }); const t0 = Date.now(); let live = null;
for (let i = 0; i < 120 && !live; i++) { await sleep(500); const v = (await send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const c = [...document.querySelectorAll('canvas[data-id-card],canvas[data-figma-badge]${phone ? '' : ',canvas[data-coffee-mug]'}')]; return c.length > 0 && c.every((x) => x.width !== 300); })()` })).result.result.value; if (v) live = (Date.now() - t0) / 1000; }
console.log(url, kind, 'all 3D live after', live, 's wall'); process.exit(0);
const m = Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map((x) => [x.name, x.value]));
const gl = (await send('Runtime.evaluate', { returnByValue: true, expression: `[...document.querySelectorAll('canvas')].map(c=>c.width+'x'+c.height).join(' ')` })).result.result.value;
console.log(url, kind, JSON.stringify({ scriptS: m.ScriptDuration.toFixed(2), taskS: m.TaskDuration.toFixed(2), layoutS: m.LayoutDuration.toFixed(2), styleS: m.RecalcStyleDuration.toFixed(2), heapMB: (m.JSHeapUsedSize/1e6).toFixed(1), canvases: gl }));
process.exit(0);
