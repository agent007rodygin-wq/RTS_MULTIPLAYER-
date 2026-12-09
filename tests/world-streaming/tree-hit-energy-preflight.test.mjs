import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../pb_hooks/tree_server_utils.js', import.meta.url), 'utf8');
const context = {
  module: { exports: {} },
  require() { throw new Error('forest mask unavailable'); },
  __hooks: '/unused',
  $os: { getenv() { return ''; } },
  console,
};
vm.runInNewContext(source, context);

test('tree hit rejects depleted energy without waiting for the write transaction', () => {
  let enteredTransaction = false;
  const app = {
    findRecordById(collection, id) {
      assert.equal(collection, 'users');
      assert.equal(id, 'player1');
      return { get(field) { assert.equal(field, 'energy'); return 0; } };
    },
    runInTransaction() { enteredTransaction = true; throw new Error('should not enter transaction'); },
  };
  const result = context.module.exports.processTreeHit(app, { id: 'player1' }, 'tree_1_1');
  assert.equal(result.status, 409);
  assert.equal(result.body.error, 'NOT_ENOUGH_ENERGY');
  assert.equal(result.body.currentEnergy, 0);
  assert.equal(enteredTransaction, false);
});
