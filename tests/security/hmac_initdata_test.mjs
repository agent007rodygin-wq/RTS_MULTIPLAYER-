// Unit tests for pb_hooks/security_utils.js — the pure-JS HMAC-SHA256 that the
// PocketBase JSVM uses for Telegram initData validation (goja has no crypto).
// Run: node tests/security/hmac_initdata_test.mjs
//
// Vectors: RFC 4231 test cases 1, 2, 6, 7 (official HMAC-SHA256 test vectors)
// plus a cross-check against Node's crypto for a full Telegram initData flow.

import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// package.json declares "type": "module", so Node would parse the pb_hooks file
// as ESM. PocketBase's JSVM instead expects the classic script/CJS style, so we
// evaluate the source in a plain script scope exactly like the JSVM would.
const require = createRequire(import.meta.url);
const securityUtilsPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../pb_hooks/security_utils.js');
const securityUtilsSource = readFileSync(securityUtilsPath, 'utf8');
const hookModule = { exports: {} };
new Function('module', 'exports', securityUtilsSource)(hookModule, hookModule.exports);
const sec = hookModule.exports;

let failures = 0;
function check(name, actual, expected) {
  const ok = actual === expected;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      expected: ${expected}\n      actual:   ${actual}`}`);
}

// ── RFC 4231 vectors ──────────────────────────────────────────────────────────
// Keys are raw byte sequences → build them via hexToBytes ('\xaa' in a JS string
// would be UTF-8-encoded to 0xC2 0xAA and change the key bytes).
const tc1 = sec.bytesToHex(sec.hmacSha256Bytes(sec.hexToBytes('0b'.repeat(20)), sec.utf8Bytes('Hi There')));
check('RFC4231 TC1', tc1, 'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7');

const tc2 = sec.hmacSha256Hex('Jefe', 'what do ya want for nothing?');
check('RFC4231 TC2', tc2, '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');

// TC6: key longer than block size (131 bytes) — exercises key hashing branch
const tc6 = sec.bytesToHex(sec.hmacSha256Bytes(sec.hexToBytes('aa'.repeat(131)),
  sec.utf8Bytes('Test Using Larger Than Block-Size Key - Hash Key First')));
check('RFC4231 TC6', tc6, '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54');

// TC7: same long key, longer message
const tc7 = sec.bytesToHex(sec.hmacSha256Bytes(sec.hexToBytes('aa'.repeat(131)),
  sec.utf8Bytes('This is a test using a larger than block-size key and a larger than block-size data. The key needs to be hashed before being used by the HMAC algorithm.')));
check('RFC4231 TC7', tc7, '9b09ffa71b942fcb27635fbcd5b0e944bfdc63644f0713938a7f51535c3a35e2');

// Node cross-check on UTF-8 (Cyrillic exercises multi-byte encoding)
const nodeRef = crypto.createHmac('sha256', 'ключ-тест-42').update('Дерево chopped 🌳').digest('hex');
check('Node cross-check UTF-8', sec.hmacSha256Hex('ключ-тест-42', 'Дерево chopped 🌳'), nodeRef);

// SHA-256 known digest
check('SHA-256("abc")', sec.sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

// constant-time compare
check('constTimeEq positive', String(sec.constantTimeHexEquals('abcd', 'ABCD')), 'true');
check('constTimeEq negative', String(sec.constantTimeHexEquals('abcd', 'abce')), 'false');
check('constTimeEq length', String(sec.constantTimeHexEquals('abc', 'abcd')), 'false');

// ── Telegram initData flow, cross-checked against Node crypto ─────────────────
const BOT_TOKEN = '12345:TEST_BOT_TOKEN';

function buildSignedInitData(botToken, fields) {
  const checkString = Object.keys(fields)
    .filter((k) => k !== 'hash')
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');
  const all = { ...fields, hash };
  return Object.keys(all)
    .sort()
    .map((k) => `${k}=${all[k]}`)
    .join('&');
}

const user = { id: 777001, first_name: 'Иван', username: 'ivan_test' };
const freshInitData = buildSignedInitData(BOT_TOKEN, {
  auth_date: String(Math.floor(Date.now() / 1000) - 60),
  query_id: 'AAF9h0BQAAAAAH-hQH2TrPJc',
  user: encodeURIComponent(JSON.stringify(user)),
});

const v = sec.validateTelegramInitData(freshInitData, BOT_TOKEN, 86400);
check('initData valid → ok', String(v.ok), 'true');
check('initData valid → user.id', String(v.user && v.user.id), '777001');
check('initData valid → username', String(v.user && v.user.username), 'ivan_test');

// Tampered user id → signature must fail
const tampered = freshInitData.replace('777001', '666000');
check('initData tampered → BAD_SIGNATURE', sec.validateTelegramInitData(tampered, BOT_TOKEN, 86400).reason, 'BAD_SIGNATURE');

// Wrong bot token → BAD_SIGNATURE
check('initData wrong token → BAD_SIGNATURE', sec.validateTelegramInitData(freshInitData, '999:OTHER_TOKEN', 86400).reason, 'BAD_SIGNATURE');

// Stale auth_date → EXPIRED
const stale = buildSignedInitData(BOT_TOKEN, {
  auth_date: String(Math.floor(Date.now() / 1000) - 172800),
  query_id: 'AAF9h0BQAAAAAH-hQH2TrPJc',
  user: encodeURIComponent(JSON.stringify(user)),
});
check('initData stale → EXPIRED', sec.validateTelegramInitData(stale, BOT_TOKEN, 3600).reason, 'EXPIRED');
check('initData stale, no maxAge → OK', String(sec.validateTelegramInitData(stale, BOT_TOKEN, 0).ok), 'true');

// Missing fields / empty input
check('initData empty → MISSING_INPUT', sec.validateTelegramInitData('', BOT_TOKEN).reason, 'MISSING_INPUT');
check('initData no user → MISSING_FIELDS', sec.validateTelegramInitData('auth_date=1730000000&hash=deadbeef', BOT_TOKEN).reason, 'MISSING_FIELDS');

// Rate limiter
const rlKey = `test:${Date.now()}`;
check('rateLimit first allowed', String(sec.checkRateLimit(rlKey, 3)), 'true');
sec.checkRateLimit(rlKey, 3); sec.checkRateLimit(rlKey, 3);
check('rateLimit 4th blocked', String(sec.checkRateLimit(rlKey, 3)), 'false');
check('rateLimit other key allowed', String(sec.checkRateLimit(rlKey + ':x', 3)), 'true');
check('telegramId digits valid', String(sec.isValidTelegramId('777001')), 'true');
check('telegramId injection rejected', String(sec.isValidTelegramId("1' || 'x")), 'false');

if (failures > 0) {
  console.error(`\n${failures} test(s) FAILED`);
  process.exit(1);
}
console.log('\nAll HMAC / initData / rate-limit tests passed.');
