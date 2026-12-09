#!/usr/bin/env node
// ─── Basingse MMO — PocketBase API rules hardening (2026-11 security pass) ──
//
// Tightens collection API rules so anonymous visitors can no longer read or
// write game state, and enables PocketBase built-in rate limiting.
//
//   node scripts/secure_api_rules.mjs                 # dry-run: show diff
//   node scripts/secure_api_rules.mjs --apply         # apply to target PB
//   node scripts/secure_api_rules.mjs --apply --rate-limits   # also enable PB rate limits
//   node scripts/secure_api_rules.mjs --restore <backup.json> # roll back rules
//
// Env required (see .env.example): PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD, PB_URL.
// Every --apply run first writes a timestamped backup JSON with the previous
// rules (use it with --restore to roll back).
//
// Compatibility contract (unchanged game behaviour):
//   - users.create stays public (registration) — starting economy is enforced
//     by the onRecordCreate hook in pb_hooks/main.pb.js.
//   - users.update stays self-only (id = @request.auth.id).
//   - private_messages rules are left untouched (already participant-scoped).
//   - tree_respawns is locked to superusers (server cron owns it).
//   - create/update/delete of game collections stay authenticated (the client
//     legitimately writes world/buildings/market rows until the server-side
//     economy migration from SECURITY_AUDIT_REPORT.md lands).

import fs from 'node:fs';

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const RATE_LIMITS = args.includes('--rate-limits');
const restoreIdx = args.indexOf('--restore');
const RESTORE_FILE = restoreIdx !== -1 ? args[restoreIdx + 1] : null;

const PB_URL = process.env.PB_URL || 'http://127.0.0.1:8090';
const EMAIL = process.env.PB_ADMIN_EMAIL || '';
const PASSWORD = process.env.PB_ADMIN_PASSWORD || '';

if (!EMAIL || !PASSWORD) {
  console.error('PB_ADMIN_EMAIL and PB_ADMIN_PASSWORD env vars are required (see .env.example).');
  process.exit(1);
}

const AUTH_RULE = '@request.auth.id != ""';
const SELF_RULE = 'id = @request.auth.id';

// Explicit per-collection plan. `null` = superuser-only in PocketBase.
const PLAN = {
  users: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: '', updateRule: SELF_RULE, deleteRule: null },
  buildings: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: AUTH_RULE, updateRule: AUTH_RULE, deleteRule: AUTH_RULE },
  map_resources: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: AUTH_RULE, updateRule: AUTH_RULE, deleteRule: AUTH_RULE },
  map_state: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: AUTH_RULE, updateRule: AUTH_RULE, deleteRule: AUTH_RULE },
  dropped_items: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: AUTH_RULE, updateRule: AUTH_RULE, deleteRule: AUTH_RULE },
  market: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: AUTH_RULE, updateRule: AUTH_RULE, deleteRule: AUTH_RULE },
  chat_messages: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: AUTH_RULE, updateRule: AUTH_RULE, deleteRule: AUTH_RULE },
  presence: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: AUTH_RULE, updateRule: AUTH_RULE, deleteRule: AUTH_RULE },
  clans: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: AUTH_RULE, updateRule: AUTH_RULE, deleteRule: AUTH_RULE },
  elections: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: AUTH_RULE, updateRule: AUTH_RULE, deleteRule: AUTH_RULE },
  leaderboard_profiles: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: AUTH_RULE, updateRule: AUTH_RULE, deleteRule: AUTH_RULE },
  history: { listRule: AUTH_RULE, viewRule: AUTH_RULE, createRule: AUTH_RULE, updateRule: AUTH_RULE, deleteRule: AUTH_RULE },
  tree_respawns: { listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null },
};

// Leave these alone entirely.
const SKIP = new Set(['private_messages']);

// Default-tighten for any other non-system collection: only reads are locked
// down, writes keep their current rules (reported for review).
function rulesFor(name, current) {
  if (PLAN[name]) return PLAN[name];
  return {
    listRule: AUTH_RULE,
    viewRule: AUTH_RULE,
    createRule: current.createRule ?? null,
    updateRule: current.updateRule ?? null,
    deleteRule: current.deleteRule ?? null,
  };
}

// PocketBase 0.23+ rate limit rule shape: { label, audience, duration, maxRequests }.
// Labels: "/path-prefix" for API routes, "*:action" for collection actions.
const RATE_LIMIT_SETTINGS = {
  enabled: true,
  rules: [
    { label: '/api/', audience: '', duration: 10, maxRequests: 300 },
    { label: '/api/basingse/', audience: '', duration: 10, maxRequests: 120 },
    { label: '*:auth', audience: '', duration: 60, maxRequests: 15 },
    { label: '*:create', audience: '', duration: 10, maxRequests: 20 },
  ],
};

async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${PB_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status}: ${JSON.stringify(json).slice(0, 300)}`);
  }
  return json;
}

function fmt(v) {
  return v === null || v === undefined ? 'null (superuser only)' : v === '' ? '"" (public!)' : `"${v}"`;
}

async function main() {
  console.log(`PocketBase: ${PB_URL}`);
  const auth = await api('/api/collections/_superusers/auth-with-password', {
    method: 'POST',
    body: { identity: EMAIL, password: PASSWORD },
  });
  const token = auth.token;
  console.log('superuser auth: OK');

  const collections = await api('/api/collections?perPage=500&sort=name', { token });
  const all = (collections.items || []).filter((c) => !c.name.startsWith('_'));

  // ── restore mode ──
  if (RESTORE_FILE) {
    const backup = JSON.parse(fs.readFileSync(RESTORE_FILE, 'utf8'));
    const saved = backup.collections || {};
    let restored = 0;
    for (const [name, rules] of Object.entries(saved)) {
      if (SKIP.has(name)) continue;
      await api(`/api/collections/${encodeURIComponent(name)}`, {
        method: 'PATCH',
        token,
        body: {
          listRule: rules.listRule ?? null,
          viewRule: rules.viewRule ?? null,
          createRule: rules.createRule ?? null,
          updateRule: rules.updateRule ?? null,
          deleteRule: rules.deleteRule ?? null,
        },
      });
      restored++;
    }
    console.log(`\nRestored previous rules for ${restored} collection(s) from ${RESTORE_FILE}`);
    if (backup.rateLimits) {
      await api('/api/settings', { method: 'PATCH', token, body: { rateLimits: backup.rateLimits } });
      console.log(`Restored previous rateLimits settings (enabled=${backup.rateLimits.enabled}).`);
    }
    return;
  }

  // ── compute target rules + diff ──
  const changes = [];
  const backup = { createdAt: new Date().toISOString(), baseUrl: PB_URL, collections: {}, settings: null };
  for (const c of all) {
    if (SKIP.has(c.name)) continue;
    const current = {
      listRule: c.listRule ?? null,
      viewRule: c.viewRule ?? null,
      createRule: c.createRule ?? null,
      updateRule: c.updateRule ?? null,
      deleteRule: c.deleteRule ?? null,
    };
    const target = rulesFor(c.name, current);
    const diff = Object.keys(target).filter((k) => String(target[k]) !== String(current[k]));
    backup.collections[c.name] = current;
    if (diff.length > 0) {
      changes.push({ name: c.name, current, target, diff });
    }
  }

  if (RATE_LIMITS) {
    const settings = await api('/api/settings', { token });
    backup.settings = { rateLimits: settings.rateLimits ?? null };
  }

  // ── backup first, always ──
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const backupFile = `pb_rules_backup_${ts}.json`;
  fs.writeFileSync(backupFile, JSON.stringify(backup, null, 2));
  console.log(`backup written: ${backupFile}`);

  // ── print diff ──
  console.log(`\nPlanned rule changes (${changes.length} collection(s)):`);
  for (const { name, current, target, diff } of changes) {
    console.log(`  [${name}]`);
    for (const k of diff) {
      console.log(`    ${k}: ${fmt(current[k])}  ->  ${fmt(target[k])}`);
    }
  }
  const skipped = all.filter((c) => SKIP.has(c.name)).map((c) => c.name);
  if (skipped.length) console.log(`  (left untouched: ${skipped.join(', ')})`);

  if (RATE_LIMITS) {
    console.log('\nPlanned rateLimits settings:');
    console.log(`  enabled: ${backup.settings?.rateLimits?.enabled ?? false} -> true`);
    for (const r of RATE_LIMIT_SETTINGS.rules) {
      console.log(`    ${r.label}: max ${r.maxRequests} requests per ${r.duration}s`);
    }
  }

  if (!APPLY) {
    console.log('\nDRY-RUN only. Re-run with --apply to write these rules.');
    return;
  }

  console.log('\nApplying…');
  let applied = 0;
  for (const { name, current, target, diff } of changes) {
    if (diff.length === 0) continue;
    await api(`/api/collections/${encodeURIComponent(name)}`, {
      method: 'PATCH',
      token,
      body: { listRule: target.listRule, viewRule: target.viewRule, createRule: target.createRule, updateRule: target.updateRule, deleteRule: target.deleteRule },
    });
    console.log(`  applied: ${name}`);
    applied++;
  }
  console.log(`Rules applied to ${applied} collection(s).`);

  if (RATE_LIMITS) {
    await api('/api/settings', { method: 'PATCH', token, body: { rateLimits: RATE_LIMIT_SETTINGS } });
    console.log('Rate limits enabled.');
  }

  console.log(`\nDone. Rollback if anything misbehaves: node scripts/secure_api_rules.mjs --restore ${backupFile}`);
}

main().catch((err) => {
  console.error('FAILED:', err.message);
  process.exit(1);
});
