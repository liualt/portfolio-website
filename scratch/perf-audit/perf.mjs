// Audit-only measuring script from the 2026-12-03 audit (notes/perf-audit.md). Serve a build (npx astro preview, or python3 -m http.server -d dist) and pass its URL.
// Audit-only: load + pan cost for a build. node perf.mjs <url> <phone|laptop>
import { spawn } from 'node:child_process';
const [url, kind = 'phone'] = process.argv.slice(2);
const port = 9700 + Math.floor(Math.random() * 200);
const prof = `/tmp/perf-audit-prof-${port}`;
const chrome = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => chrome.kill('SIGKILL'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 50 && !ws; i++) { try { const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page'); ws = new WebSocket(t.webSocketDebuggerUrl); } catch { await sleep(200); } }
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(); const events = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method) events.push(d); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evalp = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;

const phone = kind === 'phone';
const W = phone ? 412 : 1440, H = phone ? 780 : 900;
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: phone ? 2.625 : 1, mobile: phone });
if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Emulation.setCPUThrottlingRate', { rate: phone ? 4 : 1 });
// Fast 4G-ish for phone
if (phone) await send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__a = { long: 0, longN: 0, lcp: 0, ink: 0, inkN: 0, landed: 0 };
  new PerformanceObserver((l) => l.getEntries().forEach((e) => { __a.long += e.duration; __a.longN++; })).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((l) => l.getEntries().forEach((e) => (__a.lcp = e.startTime))).observe({ type: 'largest-contentful-paint', buffered: true });
  const di = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (...a) { const f = this.filter && this.filter !== 'none'; const t = performance.now(); const r = di.apply(this, a); if (f) { this.getImageData(0,0,1,1); __a.ink += performance.now() - t; __a.inkN++; } return r; };
  new MutationObserver(() => { if (!document.documentElement.classList.contains('is-presenting') && !__a.landed && document.readyState !== 'loading') __a.landed = performance.now(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
` });
let bytes = 0; const t0 = Date.now();
await send('Page.navigate', { url });
await sleep(phone ? 12000 : 7000);
for (const e of events) if (e.method === 'Network.loadingFinished') bytes += e.params.encodedDataLength;
const load = await evalp('JSON.stringify(window.__a)');

// Pan test: drag on bare paper (start in an empty spot near the bottom-middle), trace raster cost.
await send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,cc,viz', transferMode: 'ReportEvents' });
await evalp(`window.__f=[];(function l(t){__f.push(t);if(__f.length<400)requestAnimationFrame(l)})(performance.now());1`);
const cx = W / 2 + (phone ? 140 : 300), cy = H * (phone ? 0.62 : 0.85);
const steps = 60;
if (phone) {
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy }] });
  for (let i = 1; i <= steps; i++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - i * 4, y: cy - i * 3 }] }); await sleep(16); }
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
} else {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 });
  for (let i = 1; i <= steps; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx - i * 10, y: cy - i * 4, button: 'left', buttons: 1 }); await sleep(16); }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx - steps * 10, y: cy - steps * 4, button: 'left' });
}
await sleep(1500);
const traceDone = new Promise((r) => { const iv = setInterval(() => { if (events.some((e) => e.method === 'Tracing.tracingComplete')) { clearInterval(iv); r(); } }, 50); });
await send('Tracing.end'); await traceDone;
const tev = events.filter((e) => e.method === 'Tracing.dataCollected').flatMap((e) => e.params.value);
const sum = (pred) => tev.filter(pred).reduce((s, e) => s + (e.dur || 0), 0) / 1000;
const raster = sum((e) => e.name === 'RasterTask');
const paint = sum((e) => e.name === 'Paint');
const frames = await evalp(`JSON.stringify((()=>{const d=__f.slice(1).map((t,i)=>t-__f[i]);d.sort((a,b)=>a-b);return {n:d.length,p50:d[d.length>>1],p95:d[Math.floor(d.length*0.95)],max:d[d.length-1], over33:d.filter(x=>x>33).length}})())`);
const layers = await evalp(`document.querySelectorAll('canvas').length`);
console.log(JSON.stringify({ url, kind, kb: Math.round(bytes / 1024), load: JSON.parse(load), pan: { rasterMs: Math.round(raster), paintMs: Math.round(paint), frames: JSON.parse(frames) }, canvases: layers }));
process.exit(0);
