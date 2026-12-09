import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const rules = require('../pb_hooks/bus_station_rules.cjs');

test('bus station uses the taxi fleet and staff prices', () => {
  assert.deepEqual(rules.prices, {
    city: 500000, intercity: 1000000, express: 1500000,
    drivers: 2500, dispatchers: 4000, mechanics: 6000,
  });
});

test('purchase increments once for a retried request id', () => {
  const initial = rules.readState({});
  const first = rules.purchase(initial, 'city', 'abcdefghijklmnop');
  const replay = rules.purchase(first.state, 'city', 'abcdefghijklmnop');
  assert.equal(first.price, 500000);
  assert.equal(first.state.fleet.city, 1);
  assert.equal(replay.price, 0);
  assert.equal(replay.state.fleet.city, 1);
  assert.equal(replay.state.spent, 500000);
});

test('malformed saved fleet never creates negative or fractional buses', () => {
  const state = rules.readState({busStation: {
    fleet: {city: -4, intercity: 2.5, express: 3},
    staff: {drivers: 1}, spent: -10, receipts: {abcdefghijklmnop: 'city'},
  }});
  assert.deepEqual(state.fleet, {city: 0, intercity: 0, express: 3});
  assert.equal(state.staff.drivers, 1);
  assert.equal(state.spent, 0);
  assert.equal(state.receipts.abcdefghijklmnop, 'city');
});
