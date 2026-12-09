// Headless-Chromium CDP benchmark harness for the Basingse world-streaming work.
// Drives the real game (vite dev server on :3000) in headless Chromium over the
// DevTools protocol using Node's native WebSocket. No extra npm deps.
//
// Usage:
//   node scratch/perf/cdp_bench.mjs --label baseline --out scratch/perf/results-baseline.json
//
// Scenarios (each measures a fresh 8-10s window unless noted):
//   idle-zoom1        camera on benchmark cluster, zoom 1.0, no stress buildings
//   zoom-out-05       same, zoom 0.5 (max zoom-out)
//   zoom-in-2         same, zoom 2.0 (max zoom-in)
//   stress-100/300/500  N producing buildings visible at zoom 1.0
//   stress-500-zoom05   500 producing buildings at zoom 0.5
//   rapid-pan         20 hash teleports across far zones (4s window)
//   mass-completion   300 producers finishing over 10s (completions + writes)
//
// All absolute numbers are software-rendered (SwiftShader); they are for A/B
// comparison only, not as user-facing FPS numbers.
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';

const CHROME = '/snap/bin/chromium';
const PORT = 9333;
const APP = process.env.BENCH_APP || 'http://localhost:3000/';
const AUTH_FILE = '/tmp/basingse_auth.json';
const CLUSTER = { x: 880, y: 880 }; // inside zone 4_4
const VIEW_W = 1600, VIEW_H = 900;

const args = process.argv.slice(2);
const labelIdx = args.indexOf('--label');
const LABEL = labelIdx > -1 ? args[labelIdx + 1] : 'run';
const outIdx = args.indexOf('--out');
const OUT = outIdx > -1 ? args[outIdx + 1] : `scratch/perf/results-${LABEL}.json`;
// comma list of scenarios, or 'all'
const scenIdx = args.indexOf('--scenarios');
const ONLY = scenIdx > -1 ? args[scenIdx + 1].split(',') : null;

const auth = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));

// ---------------------------------------------------------------- CDP client
class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.sessionId = null;
    this.events = [];
  }
  connect() {
    return new Promise((res, rej) => {
      this.ws.onopen = res;
      this.ws.onerror = (e) => rej(new Error('ws error'));
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const msg = { id, method, params };
    if (sessionId || this.sessionId) msg.sessionId = sessionId || this.sessionId;
    this.ws.send(JSON.stringify(msg));
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          rej(new Error(`CDP timeout: ${method}`));
        }
      }, 30000);
    });
  }
  on(method, handler) { this.events.push({ method, handler }); }
  startDispatch() {
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
      } else if (msg.method) {
        for (const { method, handler } of this.events) {
          if (msg.method === method) handler(msg.params);
        }
      }
    };
  }
  async evaluate(expression, opts = {}) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      timeout: opts.timeout || 20000,
    });
    if (r.exceptionDetails) {
      throw new Error('page eval error: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    }
    return r.result?.value;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function runNode(script, args) {
  return new Promise((res, rej) => {
    const p = spawn('node', [script, ...args], { cwd: process.cwd() });
    let out = '';
    p.stdout.on('data', (d) => { out += d.toString(); });
    p.stderr.on('data', (d) => { out += d.toString(); });
    p.on('exit', (code) => (code === 0 ? res(out) : rej(new Error(`${script} exited ${code}: ${out.slice(0, 400)}`))));
  });
}

async function waitPort(port, tries = 50) {
  for (let i = 0; i < tries; i++) {
    try {
      const v = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json());
      return v;
    } catch { await sleep(300); }
  }
  throw new Error('chrome devtools port never came up');
}

// ------------------------------------------------------------------ scenarios
const SAMPLER = `(() => {
  if (window.__perfSampler) return 'already';
  const S = window.__perfSampler = { frames: [], longTasks: 0, longTaskMs: 0, startedAt: performance.now() };
  let last = performance.now();
  const loop = (t) => { const dt = t - last; last = t; S.frames.push({ t, dt }); if (S.frames.length > 9000) S.frames.splice(0, 4500); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  new PerformanceObserver((l) => { for (const e of l.getEntries()) { S.longTasks++; S.longTaskMs += e.duration; } }).observe({ entryTypes: ['longtask'] });
  window.__perfReport = (windowMs) => {
    const cutoff = performance.now() - windowMs;
    const f = S.frames.filter(fr => fr.t >= cutoff);
    if (f.length < 5) return { frames: f.length, degenerate: true };
    const dts = f.slice(1).map(fr => fr.dt).sort((a,b)=>a-b);
    const n = dts.length, avg = dts.reduce((a,b)=>a+b,0)/n;
    return {
      frameCount: n, fps: +(1000/avg).toFixed(1), avgMs: +avg.toFixed(2),
      p50Ms: +dts[Math.floor(n*0.5)].toFixed(2), p95Ms: +dts[Math.floor(n*0.95)].toFixed(2),
      p99Ms: +dts[Math.floor(n*0.99)].toFixed(2), worstMs: +dts[n-1].toFixed(2),
      longTasks: S.longTasks, longTaskMs: +S.longTaskMs.toFixed(0),
      heapMB: +(performance.memory ? performance.memory.usedJSHeapSize/1048576 : 0).toFixed(1),
    };
  };
  window.__perfReset = () => { const f = S.frames; S.frames = []; S.longTasks = 0; S.longTaskMs = 0; return f.length; };
  return 'installed';
})()`;

async function gameReady(cdp) {
  let clicked = false;
  for (let i = 0; i < 150; i++) {
    const ready = await cdp.evaluate(`(() => {
      const c = document.querySelector('canvas');
      const t = document.body ? document.body.innerText : '';
      return {
        canvas: !!c,
        // HUD markers that only exist once the world is live (the rubies
        // button's visible label is just the count; "Энергия" is real text)
        hud: t.includes('Энергия') && !t.includes('PRESS ANYWHERE'),
        pressToBegin: t.includes('PRESS ANYWHERE TO BEGIN'),
        loadingOverlay: t.includes('GAME LOADING') || t.includes('Initializing'),
      };
    })()`).catch(() => null);
    if (ready && ready.canvas && ready.hud && !ready.loadingOverlay) return ready;
    if (ready && ready.pressToBegin) {
      // pass the "press anywhere" gate: click the fullscreen overlay element;
      // retried because loadingReady && user may not both be set yet
      await cdp.evaluate(`(() => {
        const overlay = document.querySelector('div.fixed.inset-0');
        if (overlay) { overlay.click(); return 'clicked'; }
        return 'no-overlay';
      })()`).catch(() => {});
      clicked = true;
    }
    await sleep(1000);
  }
  throw new Error('game never became ready (HUD markers missing)');
}

async function setZoom(cdp, steps) {
  // steps>0 => zoom out (towards 0.5), steps<0 => zoom in (towards 2)
  for (let i = 0; i < Math.abs(steps); i++) {
    await cdp.evaluate(`(() => {
      const c = document.querySelector('canvas');
      const r = c.getBoundingClientRect();
      c.dispatchEvent(new WheelEvent('wheel', { deltaY: ${steps > 0 ? 120 : -120}, clientX: r.left + r.width/2, clientY: r.top + r.height/2, bubbles: true, cancelable: true }));
      return 'wheel';
    })()`);
    await sleep(250);
  }
  await sleep(800);
}

async function dismissTutorial(cdp) {
  let clicks = 0;
  for (let i = 0; i < 25; i++) {
    const r = await cdp.evaluate(`(() => {
      const btns = [...document.querySelectorAll('button')];
      const b = btns.find(x => (x.textContent || '').trim() === 'Продолжить');
      if (b) { b.click(); return 'clicked'; }
      return 'none';
    })()`).catch(() => null);
    if (r === 'clicked') { clicks++; await sleep(900); continue; }
    if (clicks > 0) break; // finished the tutorial chain
    await sleep(1000);
  }
  return clicks > 0;
}

async function teleport(cdp, x, y) {
  await cdp.evaluate(`location.hash = '#${x},${y}'; 'ok'`);
  await sleep(900);
  // The game rewrites the hash from the real camera position every ~650ms;
  // read it back to verify the camera actually moved there.
  const hash = await cdp.evaluate(`location.hash`);
  return hash;
}

async function measure(cdp, ms, name, meta = {}) {
  await cdp.evaluate(`window.__perfReset()`);
  await sleep(ms);
  const report = await cdp.evaluate(`window.__perfReport(${ms - 500})`);
  const extra = await cdp.evaluate(`(() => {
    const c = document.querySelector('canvas');
    const perf = window.__PERF__ ? window.__PERF__.report() : null;
    return { visibleCanvas: !!c && c.width > 0, hash: location.hash, hidden: document.hidden, perf };
  })()`);
  try {
    const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 55 });
    const { writeFile } = await import('node:fs/promises');
    await writeFile(`/tmp/bench-${name}.jpg`, Buffer.from(shot.data, 'base64'));
  } catch (e) { /* screenshots are best-effort */ }
  return { scenario: name, meta, ...report, ...extra };
}

// ------------------------------------------------------------------------ run
const userDataDir = os.homedir() + '/basingse-perf-chromium-profile';
const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${userDataDir}`,
  `--window-size=${VIEW_W},${VIEW_H}`,
  '--no-first-run', '--no-default-browser-check', '--disable-dev-shm-usage',
  '--hide-scrollbars', '--mute-audio', '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
], { stdio: ['ignore', 'pipe', 'pipe'] });
chrome.stderr.on('data', (d) => process.stderr.write('[chrome] ' + d.toString().slice(0, 300)));

const results = { label: LABEL, startedAt: new Date().toISOString(), scenarios: [], errors: [] };
try {
  const version = await waitPort(PORT);
  const browserWs = version.webSocketDebuggerUrl;
  const cdp = new Cdp(browserWs);
  await cdp.connect();
  cdp.startDispatch();
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  cdp.sessionId = sessionId;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: VIEW_W, height: VIEW_H, deviceScaleFactor: 1, mobile: false });

  // Seed auth BEFORE any app script runs on every future navigation
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('pocketbase_auth', ${JSON.stringify(JSON.stringify(auth))}); } catch (e) {}`,
  });
  await cdp.send('Page.navigate', { url: APP + `#${CLUSTER.x},${CLUSTER.y}` });
  const ready = await gameReady(cdp);
  await cdp.evaluate(SAMPLER);
  await sleep(3000); // zone data + images settle
  const authState = await cdp.evaluate(`(() => { const a = JSON.parse(localStorage.getItem('pocketbase_auth')||'null'); return a ? (a.record?.name || a.model?.name || 'noname') : 'NOAUTH'; })()`);
  console.log('[bench] game ready, auth user:', authState);
  const dismissed = await dismissTutorial(cdp);
  console.log('[bench] tutorial dismissed:', dismissed);

  const run = async (name, meta, fn) => {
    if (ONLY && !ONLY.includes(name)) return;
    try {
      console.log('[bench] scenario:', name);
      const r = await fn();
      results.scenarios.push({ name, ...meta, ...r });
      console.log(`         fps=${r.fps} avg=${r.avgMs}ms p95=${r.p95Ms}ms worst=${r.worstMs}ms frames=${r.frameCount}`);
    } catch (e) {
      results.errors.push({ scenario: name, error: String(e.message || e) });
      console.log('         ERROR:', e.message);
    }
  };

  await run('idle-zoom1', { stress: 0, zoom: 1.0 }, async () => {
    const hash = await teleport(cdp, CLUSTER.x, CLUSTER.y);
    console.log('[bench] camera hash after teleport:', hash);
    return measure(cdp, 9000, 'idle-zoom1');
  });

  await run('zoom-out-05', { stress: 0, zoom: 0.5 }, async () => {
    await setZoom(cdp, 2); // 1.0 -> 0.75 -> 0.5
    return measure(cdp, 9000, 'zoom-out-05');
  });

  await run('stress-500-zoom05', { stress: 500, zoom: 0.5 }, async () => {
    await setZoom(cdp, 0);
    return measure(cdp, 9000, 'stress-500-zoom05');
  });

  await run('zoom-in-2', { stress: 0, zoom: 2.0 }, async () => {
    await setZoom(cdp, 4); // -> 2.0 (from 0.5: 4 steps)
    return measure(cdp, 9000, 'zoom-in-2');
  });
  await setZoom(cdp, -2); // back to 1.0

  const stress = async (n, finishIn) => {
    await runNode('scratch/perf/stress_data.mjs', ['create', String(n), ...(finishIn ? ['--finish-in', String(finishIn)] : [])]);
    // let the client's zone snapshot load the new buildings
    await sleep(4000);
  };
  const unstress = async () => runNode('scratch/perf/stress_data.mjs', ['cleanup']);

  await run('stress-100', { stress: 100, zoom: 1.0 }, async () => {
    await stress(100);
    return measure(cdp, 9000, 'stress-100');
  });
  await unstress();

  await run('stress-300', { stress: 300, zoom: 1.0 }, async () => {
    await stress(300);
    return measure(cdp, 9000, 'stress-300');
  });

  await run('stress-500', { stress: 500, zoom: 0.75, note: '30x17 grid fits the 0.75 viewport' }, async () => {
    await stress(500); // stress() always rebuilds from a clean slate
    await setZoom(cdp, -1); // 1.0 -> 0.75
    return measure(cdp, 9000, 'stress-500');
  });
  await setZoom(cdp, 1); // back to 1.0

  await run('mass-completion', { stress: 500, zoom: 1.0, note: '500 completions spread over 150s, 60s window inside the stream' }, async () => {
    // buildings already exist from stress-500; reschedule their completions
    // into a measured stream (rate limits make true same-instant creation
    // impossible via API, so we patch workEndTime after creation)
    await runNode('scratch/perf/stress_data.mjs', ['patch-finish', '20', '150']);
    await sleep(20000); // wait for the stream to start
    return measure(cdp, 60000, 'mass-completion');
  });
  await unstress();

  await run('rapid-pan', { teleports: 20 }, async () => {
    // teleport around the far corner of the world
    const pts = [];
    for (let i = 0; i < 20; i++) pts.push([850 + (i * 37) % 120, 850 + (i * 53) % 120]);
    const t0 = Date.now();
    for (const [x, y] of pts) await teleport(cdp, x, y);
    const report = await cdp.evaluate(`window.__perfReport(4500)`);
    return { ...report, panDurationMs: Date.now() - t0 };
  });

  await run('post-pan-settle', { note: 'after pan, idle 8s' }, async () => measure(cdp, 8500, 'post-pan-settle'));

  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.log('[bench] wrote', OUT);
} catch (e) {
  results.errors.push({ scenario: 'fatal', error: String(e.message || e) });
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.error('[bench] FATAL:', e);
} finally {
  chrome.kill('SIGKILL');
}
