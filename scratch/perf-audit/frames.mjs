// Pans the canvas in headless Chromium on the real graphics card and times every frame, to compare
// ?off= switches on a laptop. Added 2026-12-03 (notes/perf-audit.md). Headless Chromium draws at
// 60 Hz, so a frame is late past 25 ms (one and a half refreshes).
// Usage: GPU=intel|nvidia node frames.mjs <url> [runs]
import { spawn } from 'node:child_process';
const [url, runs = '1'] = process.argv.slice(2);
const gpu = process.env.GPU === 'nvidia' ? ['--use-angle=vulkan', '--enable-features=Vulkan'] : ['--use-angle=gl-egl'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function once() {
  const port = 9300 + Math.floor(Math.random() * 90);
  const chrome = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--ignore-gpu-blocklist', ...gpu, `--user-data-dir=/tmp/perf-audit-f-${port}`, 'about:blank'], { stdio: 'ignore' });
  let ws; for (let i = 0; i < 50 && !ws; i++) { try { const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page'); ws = new WebSocket(t.webSocketDebuggerUrl); } catch { await sleep(200); } }
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (e) => { const raw = await send('Runtime.evaluate', { returnByValue: true, expression: e }); if (!raw.result) { console.error('evaluate failed', JSON.stringify(raw).slice(0, 300)); return undefined; } const r = raw.result; if (r.exceptionDetails) console.error(r.exceptionDetails.exception?.description); return r.result.value; };
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__f = { on: false, gaps: [], last: 0, long: 0, longMs: 0, loadLongMs: 0 };
    const tick = (t) => { const f = window.__f; if (f.on) { if (f.last) f.gaps.push(t - f.last); f.last = t; } else f.last = 0; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (__f.on) { __f.long++; __f.longMs += e.duration; } else __f.loadLongMs += e.duration; })).observe({ type: 'longtask', buffered: true });
  ` });
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url }); await sleep(8000);
  const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await ev('__f.on = true; __f.gaps = []; __f.long = 0; __f.longMs = 0; true');
  // Four slow drags round a loop and two flicks that glide, from bare paper below the slips.
  const paths = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (const [dx, dy] of paths) {
    await mouse('mousePressed', 960, 900);
    for (let i = 1; i <= 90; i++) { await mouse('mouseMoved', 960 + dx * i * 6, 900 + dy * i * 4); await sleep(8); }
    await sleep(80); await mouse('mouseReleased', 960 + dx * 540, 900 + dy * 360); await sleep(200);
  }
  for (const dx of [1, -1]) {
    await mouse('mousePressed', 960, 900);
    for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', 960 + dx * i * 30, 900); await sleep(8); }
    await mouse('mouseReleased', 960 + dx * 240, 900); await sleep(1500);
  }
  const f = await ev('({ gaps: __f.gaps, long: __f.long, longMs: __f.longMs, loadLongMs: __f.loadLongMs })');
  chrome.kill('SIGKILL');
  const g = f.gaps.filter((x) => x < 1000).sort((a, b) => a - b);
  const q = (p) => g[Math.min(g.length - 1, Math.floor(g.length * p))];
  return { frames: g.length, median: q(0.5), p95: q(0.95), late: g.filter((x) => x > 25).length, worst: g[g.length - 1], long: f.long, longMs: Math.round(f.longMs), loadLongMs: Math.round(f.loadLongMs) };
}

for (let r = 0; r < +runs; r++) {
  const s = await once();
  console.log(`${url} ${process.env.GPU || 'intel'} frames ${s.frames} median ${s.median.toFixed(1)} p95 ${s.p95.toFixed(1)} late ${s.late} (${((s.late / s.frames) * 100).toFixed(1)}%) worst ${s.worst.toFixed(0)} | pan long tasks ${s.long} (${s.longMs} ms) | load long tasks ${s.loadLongMs} ms`);
}
process.exit(0);
