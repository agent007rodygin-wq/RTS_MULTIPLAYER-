// Production CPU profiler: drives the REAL deployed game
// (https://basingsecryptocity.duckdns.org) in headless Chromium, samples the
// V8 CPU profiler for N seconds while the game runs (incl. camera moves),
// then aggregates self-time per function. Names the actual bottleneck code.
//
// Usage: node scratch/perf/prod_cpu_profile.mjs [seconds] [position "x,y"]
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';

const CHROME = '/snap/bin/chromium';
const PORT = 9335;
const APP = 'https://basingsecryptocity.duckdns.org/';
const SECONDS = Number(process.argv[2] || 15);
const POS = process.argv[3] || '997,969';
const AUTH_FILE = '/tmp/basingse_prod_auth.json';
const auth = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.sessionId = null;
  }
  connect() { return new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = () => rej(new Error('ws error')); }); }
  send(method, params = {}) {
    const id = ++this.id;
    const msg = { id, method, params };
    if (this.sessionId) msg.sessionId = this.sessionId;
    this.ws.send(JSON.stringify(msg));
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error(`CDP timeout: ${method}`)); } }, 60000);
    });
  }
  on(method, handler) {
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message || JSON.stringify(msg.error))) : res(msg.result);
      } else if (msg.method === method) handler(msg.params);
    };
  }
  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, timeout: 30000 });
    if (r.exceptionDetails) throw new Error('page eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 400));
    return r.result?.value;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const userDataDir = os.homedir() + '/basingse-prod-chromium-profile';
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${userDataDir}`,
  '--window-size=1600,900', '--no-first-run', '--no-default-browser-check',
  '--disable-dev-shm-usage', '--mute-audio',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding', '--ignore-certificate-errors',
], { stdio: ['ignore', 'pipe', 'pipe'] });

chrome.on('error', () => {});
try {
  let version = null;
  for (let i = 0; i < 50; i++) {
    try { version = await fetch(`http://127.0.0.1:${PORT}/json/version`).then((r) => r.json()); break; } catch { await sleep(300); }
  }
  if (!version) throw new Error('devtools port never came up');
  const cdp = new Cdp(version.webSocketDebuggerUrl);
  await cdp.connect();
  let loadFired = false;
  cdp.on('Page.loadEventFired', () => { loadFired = true; });
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  cdp.ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && cdp.pending.has(msg.id)) {
      const { res, rej } = cdp.pending.get(msg.id);
      cdp.pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message || JSON.stringify(msg.error))) : res(msg.result);
    } else if (msg.method === 'Page.loadEventFired') loadFired = true;
  };
  cdp.sessionId = sessionId;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('pocketbase_auth', ${JSON.stringify(JSON.stringify(auth))}); } catch (e) {}`,
  });

  loadFired = false;
  await cdp.send('Page.navigate', { url: APP + `#${POS}` });
  for (let i = 0; i < 120 && !loadFired; i++) await sleep(500);
  // wait for the game to be playable
  for (let i = 0; i < 90; i++) {
    const ok = await cdp.evaluate(`(() => ({ c: !!document.querySelector('canvas'), loading: document.body && document.body.innerText.includes('Initializing') }))()`).catch(() => null);
    if (ok && ok.c && !ok.loading) break;
    await sleep(1000);
  }
  console.log('[prof] stationary warm-up 60s'); await sleep(60000); // idle session
  console.log('[prof] game ready, user:', await cdp.evaluate(`(() => { const a = JSON.parse(localStorage.getItem('pocketbase_auth')||'{}'); return (a.model||{}).name || 'unknown'; })()`));

  // install frame sampler to correlate
  await cdp.evaluate(`(() => {
    if (window.__perfSampler) return 'already';
    const S = window.__perfSampler = { frames: [], longTasks: 0, longTaskMs: 0 };
    let last = performance.now();
    const loop = (t) => { const dt = t - last; last = t; S.frames.push({ t, dt }); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { S.longTasks++; S.longTaskMs += e.duration; } }).observe({ entryTypes: ['longtask'] });
    return 'ok';
  })()`);

  console.log(`[prof] CPU profiling for ${SECONDS}s at #${POS} (with camera moves)...`);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); // 0.2ms resolution
  await cdp.send('Profiler.start');
  const profileStart = Date.now();

  // reproduce user behavior during profiling: some panning along the bottom edge
  const panTargets = [];
  const [px, py] = POS.split(',').map(Number);
  for (let i = 1; i <= 0; i++) {
    panTargets.push([Math.max(2, px - i * 25), Math.max(2, py - ((i * 17) % 40))]);
  }
  const panPromise = (async () => {
    for (const [x, y] of panTargets) {
      await cdp.evaluate(`location.hash = '#${x},${y}'; 'ok'`).catch(() => {});
      await sleep(2500);
    }
  })();

  await sleep(SECONDS * 1000);
  await panPromise;
  const { profile } = await cdp.send('Profiler.stop');

  // aggregate self time per function
  const nodesById = new Map(profile.nodes.map((n) => [n.id, n]));
  const selfHits = new Map();
  for (const n of profile.nodes) {
    const hits = n.hitCount || 0;
    if (hits > 0) {
      const cf = n.callFrame;
      const url = (cf.url || '').replace(/^https?:\/\/[^/]+/, '');
      const key = `${cf.functionName || '(anonymous)'} @ ${url}:${cf.lineNumber + 1}`;
      selfHits.set(key, (selfHits.get(key) || 0) + hits);
    }
  }
  const totalSamples = profile.samples ? profile.samples.length : [...selfHits.values()].reduce((a, b) => a + b, 0);
  const sampleMs = (profile.endTime - profile.startTime) / 1000;
  const top = [...selfHits.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([k, hits]) => ({ selfMs: +((hits / totalSamples) * sampleMs * 1000).toFixed(1), pct: +((hits / totalSamples) * 100).toFixed(1), fn: k }));

  const frames = await cdp.evaluate(`(() => { const S = window.__perfSampler; const dts = S.frames.slice(1).map(f => f.dt).sort((a,b)=>a-b); const n = dts.length; return { frames: n, avgMs: n ? +(dts.reduce((a,b)=>a+b,0)/n).toFixed(2) : null, p95: n ? +dts[Math.floor(n*0.95)].toFixed(1) : null, worst: n ? +dts[n-1].toFixed(1) : null, longTasks: S.longTasks, longTaskMs: Math.round(S.longTaskMs) }; })()`);

  const result = { position: POS, profiledSeconds: SECONDS, totalSamples, sampleMs: +sampleMs.toFixed(1), frames, topFunctions: top };
  fs.writeFileSync(`scratch/perf/idle-current-profile.json`, JSON.stringify(result, null, 1));
  fs.writeFileSync(`scratch/perf/idle-current-profile-raw.json`, JSON.stringify(profile));
  console.log('[prof] frames:', JSON.stringify(frames));
  console.log('[prof] TOP self-time functions:');
  for (const t of top.slice(0, 20)) console.log(`  ${String(t.selfMs).padStart(8)}ms ${String(t.pct).padStart(5)}%  ${t.fn.slice(0, 110)}`);
} catch (e) {
  console.error('[prof] FATAL:', e.message || e);
  process.exitCode = 1;
} finally {
  try { chrome.kill('SIGKILL'); } catch {}
}
