// World-streaming benchmark stress data manager.
// Creates/removes N "producing" garden beds (buildingId 70) owned by the
// benchmark account in a remote corner zone (4_4), so live players are not
// affected. All records are tagged with gameId prefix 'perf_' and cleaned up
// by the same script. Usage:
//   node scratch/perf/stress_data.mjs create 500
//   node scratch/perf/stress_data.mjs create 500 --finish-in 3
//   node scratch/perf/stress_data.mjs cleanup
//   node scratch/perf/stress_data.mjs status
import fs from 'node:fs';

const PB = 'http://127.0.0.1:8090';
const auth = JSON.parse(fs.readFileSync('/tmp/basingse_auth.json', 'utf8'));
const TOKEN = auth.token;
const OWNER_ID = auth.model?.id || auth.record?.id || 'qa6ewasiy9jhjp5';
const OWNER_NAME = auth.model?.name || auth.record?.name || 'ForestTestAgent';
const GAME_ID_PREFIX = 'perf_';
// Benchmark cluster: zone 4_4 (tiles 800-999), origin tile. Grid is filled
// row-major, 1 tile apart, so a camera centered at CLUSTER_ORIGIN sees all of
// them at zoom >= 0.75.
const CLUSTER_ORIGIN = { x: 880, y: 880 };
const ZONE_ID = '4_4';

const cmd = process.argv[2];
const count = Number(process.argv[3] || 0);
const finishInArgIdx = process.argv.indexOf('--finish-in');
const finishInSeconds = finishInArgIdx > -1 ? Number(process.argv[finishInArgIdx + 1]) : null;

const headers = () => ({ 'Authorization': TOKEN, 'Content-Type': 'application/json' });

async function pbFetch(url, opts = {}) {
  // PocketBase rate-limits bursts (429). Retry with generous backoff so bulk
  // create/cleanup runs complete reliably (~2-3 req/s sustained limit).
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await fetch(url, opts);
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 500 + attempt * 400 + Math.random() * 300));
      continue;
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`PB ${res.status}: ${body.slice(0, 300)}`);
    }
    return res.json();
  }
  throw new Error('PB 429: retry limit exhausted');
}

function buildRecord(i, workEndTime) {
  // Rectangular grid sized to the isometric viewport: at zoom 1.0 the visible
  // tile area is ~26x14 tiles, at zoom 0.75 ~35x19, at zoom 0.5 ~47x32.
  // A square grid would waste most records off-screen (iso projection turns a
  // tile-square into a screen diamond many viewports wide).
  const n = count || 1;
  const side = Math.ceil(Math.sqrt(n));
  const cols = Math.min(30, side);
  const rows = Math.ceil(n / cols);
  const row = Math.floor(i / cols);
  const col = i % cols;
  const x = CLUSTER_ORIGIN.x + col - Math.floor(cols / 2);
  const y = CLUSTER_ORIGIN.y + row - Math.floor(rows / 2);
  const gameId = `${GAME_ID_PREFIX}${Date.now().toString(36)}${i}`;
  const data = {
    buildingId: '70',
    x,
    y,
    zoneId: ZONE_ID,
    ownerId: OWNER_ID,
    ownerName: OWNER_NAME,
    gameId,
    hp: 40,
    maxHp: 40,
    isConstructing: false,
    constructionEndTime: 0,
    timestamp: Date.now(),
    type: 'default',
    workState: 'working',
  };
  if (workEndTime) data.workEndTime = workEndTime;
  return {
    gameId,
    buildingId: 70,
    x,
    y,
    level: 0,
    ownerId: OWNER_ID,
    ownerName: OWNER_NAME,
    zoneId: ZONE_ID,
    data,
  };
}

async function listPerfBuildings() {
  const items = [];
  let page = 1;
  for (;;) {
    const res = await pbFetch(
      `${PB}/api/collections/buildings/records?perPage=200&page=${page}&filter=${encodeURIComponent('ownerId="' + OWNER_ID + '" && gameId~"perf_"')}`,
      { headers: headers() },
    );
    items.push(...res.items);
    if (items.length >= res.totalItems || res.items.length === 0) break;
    page++;
  }
  return items;
}

async function create(n, finishIn) {
  const existing = await listPerfBuildings();
  if (existing.length > 0) {
    console.log(`[stress] ${existing.length} perf buildings already exist; cleaning first`);
    await cleanup();
  }
  const workEndTime = finishIn ? Date.now() + finishIn * 1000 : Date.now() + 6 * 60 * 60 * 1000;
  const t0 = Date.now();
  let ok = 0;
  const errors = [];
  const CONCURRENCY = 6;
  // Top-up rounds: rate limiting (429) can reject a portion of the first
  // pass; retry the shortfall up to 3 rounds until the target count exists.
  let remaining = n;
  for (let round = 0; round < 4 && remaining > 0; round++) {
    const queue = Array.from({ length: remaining }, (_, i) => i);
    let roundOk = 0;
    await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        for (;;) {
          const i = queue.pop();
          if (i === undefined) return;
          try {
            await pbFetch(`${PB}/api/collections/buildings/records`, {
              method: 'POST',
              headers: headers(),
              body: JSON.stringify(buildRecord(round * n + i, workEndTime)),
            });
            roundOk++;
          } catch (e) {
            errors.push(String(e.message || e).slice(0, 160));
          }
        }
      }),
    );
    ok += roundOk;
    const have = (await listPerfBuildings()).length;
    remaining = n - have;
    console.log(`[stress] round ${round}: +${roundOk} (total ${have}/${n})`);
    if (remaining > 0 && round < 3) await new Promise((r) => setTimeout(r, 3000));
  }
  console.log(`[stress] created ${ok}/${n} producing buildings in zone ${ZONE_ID} around (${CLUSTER_ORIGIN.x},${CLUSTER_ORIGIN.y}) in ${Date.now() - t0}ms; workEndTime=${new Date(workEndTime).toISOString()}`);
  if (errors.length) console.log(`[stress] errors (${errors.length}):`, errors.slice(0, 3));
}

async function cleanup() {
  const items = await listPerfBuildings();
  const t0 = Date.now();
  let ok = 0;
  const errors = [];
  const CONCURRENCY = 6;
  const queue = [...items];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (;;) {
        const rec = queue.pop();
        if (!rec) return;
        try {
          await fetch(`${PB}/api/collections/buildings/records/${rec.id}`, {
            method: 'DELETE',
            headers: headers(),
          });
          ok++;
        } catch (e) {
          errors.push(String(e.message || e).slice(0, 160));
        }
      }
    }),
  );
  console.log(`[stress] deleted ${ok}/${items.length} perf buildings in ${Date.now() - t0}ms`);
  if (errors.length) console.log(`[stress] errors (${errors.length}):`, errors.slice(0, 3));
}

async function status() {
  const items = await listPerfBuildings();
  console.log(`[stress] perf buildings: ${items.length}`);
  if (items[0]) {
    console.log(`[stress] sample workState=${items[0].data?.workState} workEndTime=${items[0].data?.workEndTime ? new Date(items[0].data.workEndTime).toISOString() : 'none'}`);
  }
}

// patch-finish <delaySec> <spreadSec>: reschedule every perf building's
// workEndTime = now + delay + i*(spread/count). Used for the mass-completion
// benchmark: the completion stream starts delay seconds from now and lasts
// spread seconds. Keeps data JSON and the top-level column in sync the same
// way the game's own writes do.
const patchDelayIdx = process.argv.indexOf('--patch-finish');
async function patchFinish(delaySec, spreadSec) {
  const items = await listPerfBuildings();
  if (items.length === 0) throw new Error('no perf buildings to patch');
  const now = Date.now();
  let ok = 0;
  for (let i = 0; i < items.length; i++) {
    const rec = items[i];
    const data = { ...(rec.data || {}) };
    data.workEndTime = now + delaySec * 1000 + Math.round((i * spreadSec * 1000) / items.length);
    try {
      await pbFetch(`${PB}/api/collections/buildings/records/${rec.id}`, {
        method: 'PATCH',
        headers: headers(),
        body: JSON.stringify({ workEndTime: data.workEndTime, data }),
      });
      ok++;
    } catch (e) {
      console.log(`[stress] patch error: ${String(e.message || e).slice(0, 120)}`);
    }
  }
  console.log(`[stress] patched workEndTime for ${ok}/${items.length} buildings; stream starts +${delaySec}s, lasts ${spreadSec}s`);
}

if (cmd === 'create') await create(count, finishInSeconds);
else if (cmd === 'cleanup') await cleanup();
else if (cmd === 'status') await status();
else if (cmd === 'patch-finish') await patchFinish(Number(process.argv[3] || 90), Number(process.argv[4] || 150));
else {
  console.log('usage: node scratch/perf/stress_data.mjs create <n> [--finish-in <sec>] | cleanup | status | patch-finish <delaySec> <spreadSec>');
  process.exit(1);
}
