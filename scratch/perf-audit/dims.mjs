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
const r = await send('Runtime.evaluate', { returnByValue: true, expression: `(()=>{const s=document.querySelector('[data-sheet]');const sc=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--opening-scale'));const rem=parseFloat(getComputedStyle(document.documentElement).fontSize);const ink=document.querySelector('.ink-bake');const res=document.querySelector('[data-resume-open] .art');const rb=res&&res.getBoundingClientRect();return {scale:sc,sheetRem:[s.offsetWidth/rem,s.offsetHeight/rem],sheetScreenPx:[Math.round(s.offsetWidth*sc),Math.round(s.offsetHeight*sc)],layerDevicePx:Math.round(s.offsetWidth*sc*${dpr}*s.offsetHeight*sc*${dpr}/1e6)+'MP', viewportMP:Math.round(${W}*${H}*${dpr}*${dpr}/1e5)/10, ratioToViewport:Math.round(s.offsetWidth*sc*s.offsetHeight*sc/(${W}*${H})*10)/10, ink: ink&&[ink.width,ink.height], resumeOnScreen: rb&&[Math.round(rb.width),Math.round(rb.height)]}})()` });
console.log(url, W + 'x' + H + '@' + dpr, JSON.stringify(r.result.result.value));
process.exit(0);
