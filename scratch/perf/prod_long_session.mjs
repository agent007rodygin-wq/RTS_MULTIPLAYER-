// Long-session production profiler: loads the deployed game, lets the session
// "age" for N minutes (chat accumulation, realtime events, timers), then CPU
// profiles a 20s window and logs the long-task cadence. Reproduces the
// user's sustained ~230ms-task lag pattern in a controlled headless tab.
//
// Usage: node scratch/perf/prod_long_session.mjs [ageMinutes] [profileSeconds] ["x,y"]
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';

const CHROME = '/snap/bin/chromium';
const PORT = 9336;
const APP = 'https://basingsecryptocity.duckdns.org/';
const AGE_MIN = Number(process.argv[2] || 5);
const PROF_S = Number(process.argv[3] || 20);
const POS = process.argv[4] || '997,969';
const auth = JSON.parse(fs.readFileSync('/tmp/basingse_prod_auth.json', 'utf8'));

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl); this.id = 0; this.pending = new Map(); this.sessionId = null; this.handlers = [];
  }
  connect() { return new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = () => rej(new Error('ws error')); }); }
  dispatch(msg) {
    if (msg.id && this.pending.has(msg.id)) {
      const { res, rej } = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message || JSON.stringify(msg.error))) : res(msg.result);
    } else if (msg.method) {
      for (const h of this.handlers) if (h.method === msg.method) h.fn(msg.params);
    }
  }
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
  on(method, fn) { this.handlers.push({ method, fn }); }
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

try {
  let version = null;
  for (let i = 0; i < 50; i++) {
    try { version = await fetch(`http://127.0.0.1:${PORT}/json/version`).then((r) => r.json()); break; } catch { await sleep(300); }
  }
  if (!version) throw new Error('devtools port never came up');
  const cdp = new Cdp(version.webSocketDebuggerUrl);
  await cdp.connect();
  cdp.ws.onmessage = (ev) => cdp.dispatch(JSON.parse(ev.data));
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  cdp.sessionId = sessionId;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('pocketbase_auth', ${JSON.stringify(JSON.stringify(auth))}); } catch (e) {}`,
  });
  await cdp.send('Page.navigate', { url: APP + `#${POS}` });
  for (let i = 0; i < 120; i++) {
    const ok = await cdp.evaluate(`(() => ({ c: !!document.querySelector('canvas'), loading: document.body && document.body.innerText.includes('Initializing') }))()`).catch(() => null);
    if (ok && ok.c && !ok.loading) break;
    await sleep(1000);
  }
  await sleep(4000);
  console.log('[long] game ready, user:', await cdp.evaluate(`(() => { const a = JSON.parse(localStorage.getItem('pocketbase_auth')||'{}'); return (a.model||{}).name || 'unknown'; })()`));

  // continuous instrumentation
  await cdp.evaluate(`(() => {
    if (window.__perfSampler) return 'already';
    const S = window.__perfSampler = { frames: [], longTasks: 0, longTaskMs: 0 };
    let last = performance.now();
    const loop = (t) => { const dt = t - last; last = t; S.frames.push({ t, dt }); if (S.frames.length > 12000) S.frames.splice(0, 6000); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    window.__ltLog = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { S.longTasks++; S.longTaskMs += e.duration; window.__ltLog.push({ t: Math.round(e.startTime), d: Math.round(e.duration) }); } }).observe({ entryTypes: ['longtask'] });
    return 'ok';
  })()`);

  console.log(`[long] aging session for ${AGE_MIN} min at #${POS}...`);
  const ageEnd = Date.now() + AGE_MIN * 60000;
  while (Date.now() < ageEnd) {
    await sleep(60000);
    const stats = await cdp.evaluate(`(() => { const S = window.__perfSampler; return { lt: S.longTasks, ltMs: Math.round(S.longTaskMs), heapMB: +(performance.memory ? performance.memory.usedJSHeapSize/1048576 : 0).toFixed(0) }; })()`);
    console.log(`[long]  t+${Math.round((AGE_MIN*60000 - (ageEnd - Date.now()))/1000)}s: longTasks=${stats.lt} blockedMs=${stats.ltMs} heap=${stats.heapMB}MB`);
  }

  const preStats = await cdp.evaluate(`(() => { const S = window.__perfSampler; const dts = S.frames.slice(1).map(f=>f.dt); dts.sort((a,b)=>a-b); const n = dts.length; return { lt: S.longTasks, ltMs: Math.round(S.longTaskMs), frames: n, avg: n ? +(dts.reduce((a,b)=>a+b,0)/n).toFixed(2) : null, p95: n ? +dts[Math.floor(n*0.95)].toFixed(1) : null, worst: n ? +dts[n-1].toFixed(1) : null, heapMB: +(performance.memory ? performance.memory.usedJSHeapSize/1048576 : 0).toFixed(0) }; })()`);
  console.log('[long] PRE-PROFILE session stats:', JSON.stringify(preStats));

  console.log(`[long] CPU profiling ${PROF_S}s...`);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  await sleep(PROF_S * 1000);
  const { profile } = await cdp.send('Profiler.stop');

  const selfHits = new Map();
  for (const n of profile.nodes) {
    if (n.hitCount > 0) {
      const cf = n.callFrame;
      const url = (cf.url || '').replace(/^https?:\/\/[^/]+/, '');
      const key = `${cf.functionName || '(anonymous)'} @ ${url}:${cf.lineNumber + 1}`;
      selfHits.set(key, (selfHits.get(key) || 0) + n.hitCount);
    }
  }
  const totalSamples = profile.samples ? profile.samples.length : [...selfHits.values()].reduce((a, b) => a + b, 0);
  const sampleSec = (profile.endTime - profile.startTime) / 1000;
  const top = [...selfHits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30)
    .map(([k, hits]) => ({ pct: +((hits / totalSamples) * 100).toFixed(2), selfMs: +((hits / totalSamples) * sampleSec * 1000).toFixed(0), fn: k }));

  const postStats = await cdp.evaluate(`(() => { const S = window.__perfSampler; const dts = S.frames.slice(1).map(f=>f.dt); dts.sort((a,b)=>a-b); const n = dts.length; return { lt: S.longTasks, ltMs: Math.round(S.longTaskMs), frames: n, avg: n ? +(dts.reduce((a,b)=>a+b,0)/n).toFixed(2) : null, p95: n ? +dts[Math.floor(n*0.95)].toFixed(1) : null, worst: n ? +dts[n-1].toFixed(1) : null }; })()`);
  const ltLog = await cdp.evaluate(`(() => { const L = window.__ltLog.slice(-60); const gaps = []; for (let i = 1; i < L.length; i++) gaps.push(L[i].t - L[i-1].t); const hist = {}; for (const g of gaps) { const k = Math.round(g/250)*250; hist[k] = (hist[k]||0)+1; } return { last60: L, gapHist: Object.fromEntries(Object.entries(hist).sort((a,b)=>b[1]-a[1]).slice(0,8)) }; })()`);

  fs.writeFileSync('scratch/perf/prod-long-profile.json', JSON.stringify({ preStats, postStats, ltLog, top }, null, 1));
  fs.writeFileSync('scratch/perf/prod-long-profile-raw.json', JSON.stringify(profile));
  console.log('[long] POST stats:', JSON.stringify(postStats));
  console.log('[long] long-task gap histogram:', JSON.stringify(ltLog.gapHist));
  console.log('[long] TOP self-time functions:');
  for (const t of top.slice(0, 18)) console.log(`  ${String(t.selfMs).padStart(7)}ms ${String(t.pct).padStart(5)}%  ${t.fn.slice(0, 110)}`);
} catch (e) {
  console.error('[long] FATAL:', e.message || e);
  process.exitCode = 1;
} finally {
  chrome.kill('SIGKILL');
}
