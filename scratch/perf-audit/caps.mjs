// Audit-only measuring script from the 2026-12-03 audit (notes/perf-audit.md). Serve a build (npx astro preview, or python3 -m http.server -d dist) and pass its URL.
import { spawn } from 'node:child_process';
const [url, W, H, dpr] = process.argv.slice(2);
const port = 9900 + Math.floor(Math.random() * 90);
const chrome = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--user-data-dir=/tmp/perf-audit-d-${port}`, 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => chrome.kill('SIGKILL'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws; for (let i = 0; i < 50 && !ws; i++) { try { const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page'); ws = new WebSocket(t.webSocketDebuggerUrl); } catch { await sleep(200); } }
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: +dpr, mobile: +W < 600 });
await send('Page.navigate', { url }); await sleep(6000);
const r = await send("Runtime.evaluate", { returnByValue: true, expression: `[...document.querySelectorAll("[data-work]")].filter(w=>w.querySelector(".meta")).slice(0,12).map(w=>{const a=w.querySelector("[data-card-art]").getBoundingClientRect(),t=w.querySelector(".title").getBoundingClientRect(),m=w.querySelector(".meta").getBoundingClientRect();return w.querySelector(".title").textContent.trim()+" print["+Math.round(a.left)+","+Math.round(a.right)+"] title["+Math.round(t.left)+","+Math.round(t.right)+"] meta["+Math.round(m.left)+","+Math.round(m.right)+"]"+(w.querySelector(".caption").hasAttribute("data-cut")?" CUT-HIDDEN":"")})` });
console.log(url, W + 'x' + H + '@' + dpr, JSON.stringify(r.result.result.value));
process.exit(0);
