import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {test} from 'node:test';

const require = createRequire(import.meta.url);
const rules = require('../pb_hooks/bus_station_rules.cjs');
const source = fs.readFileSync(new URL('../pb_hooks/bus_station.pb.js', import.meta.url), 'utf8');
const record = (initial) => ({
    values: {...initial}, id: initial.id,
    get(key) { return this.values[key]; },
    getString(key) { const value = this.values[key]; return typeof value === 'string' ? value : JSON.stringify(value ?? ''); },
    set(key, value) { this.values[key] = value; },
});
const setup = ({owner = 'alice', gold = 2000000} = {}) => {
    const routes = new Map();
    const updates = [];
    const creates = [];
    const station = record({id: 'station', ownerId: owner, buildingId: 7980021, data: '{}', hp: 5000});
    const player = record({id: owner, gold, data: JSON.stringify({gold})});
    const saves = [];
    const tx = {
        findRecordById(collection, id) {
            if (collection === 'buildings' && id === station.id) return station;
            if (collection === 'users' && id === player.id) return player;
            throw Error('NOT_FOUND');
        },
        save(item) { saves.push(item); },
    };
    const app = {runInTransaction(fn) {
        const beforeStation = structuredClone(station.values);
        const beforePlayer = structuredClone(player.values);
        try { return fn(tx); }
        catch (error) { station.values = beforeStation; player.values = beforePlayer; throw error; }
    }};
    const ErrorType = class extends Error {
        constructor(...args) { super(args.find(value => typeof value === 'string') || ''); }
    };
    vm.runInNewContext(source, {
        routerAdd: (_method, path, fn) => routes.set(path, fn),
        onRecordUpdateRequest: fn => updates.push(fn),
        onRecordCreateRequest: fn => creates.push(fn),
        BadRequestError: ErrorType, ForbiddenError: ErrorType, ApiError: ErrorType,
        $apis: {requireAuth: () => null, bodyLimit: () => null},
        __hooks: '/hooks',
        require: path => path.endsWith('bus_station_rules.cjs') ? rules : {saveAccount: (_tx, item) => tx.save(item)},
        Date, Number, JSON, Object,
    });
    const run = (body, uid = owner) => routes.get('/api/basingse/bus-station')({
        requestInfo: () => ({body}), auth: {id: uid}, app,
        json: (_code, value) => value,
    });
    return {station, player, saves, run, updates, creates, app};
};

test('bus purchase charges once and replay returns the same fleet', () => {
    const env = setup();
    const body = {action: 'buy', buildingId: 'station', kind: 'city', requestId: 'abcdefghijklmnop'};
    const first = env.run(body);
    const replay = env.run(body);
    assert.equal(first.fleet.city, 1);
    assert.equal(replay.fleet.city, 1);
    assert.equal(env.player.get('gold'), 1500000);
    assert.equal(env.run({action: 'status', buildingId: 'station', requestId: body.requestId}).confirmedRequest, true);
});

test('request id cannot buy a different class after it was used', () => {
    const env = setup();
    const requestId = 'abcdefghijklmnop';
    env.run({action: 'buy', buildingId: 'station', kind: 'city', requestId});
    assert.throws(() => env.run({action: 'buy', buildingId: 'station', kind: 'express', requestId}), /BUS_STATION_REQUEST_REUSED/);
    assert.equal(env.player.get('gold'), 1500000);
    assert.equal(env.run({action: 'status', buildingId: 'station'}).fleet.express, 0);
});

test('insufficient funds and non-owner leave fleet untouched', () => {
    const env = setup({gold: 10});
    assert.throws(() => env.run({action: 'buy', buildingId: 'station', kind: 'express', requestId: 'abcdefghijklmnop'}), /BUS_STATION_INSUFFICIENT_COINS/);
    assert.throws(() => env.run({action: 'status', buildingId: 'station'}, 'stranger'), /BUS_STATION_FORBIDDEN/);
    assert.equal(env.player.get('gold'), 10);
    assert.equal(env.run({action: 'status', buildingId: 'station'}).fleet.express, 0);
});

test('older building update cannot erase the purchased bus', () => {
    const env = setup();
    env.run({action: 'buy', buildingId: 'station', kind: 'city', requestId: 'abcdefghijklmnop'});
    const incoming = record({id: 'station', buildingId: 7980021, data: JSON.stringify({workState: 'working'})});
    env.updates[0]({record: incoming, app: env.app, requestInfo: () => ({body: {data: incoming.get('data')}}), next: () => {}});
    assert.equal(JSON.parse(incoming.getString('data')).busStation.fleet.city, 1);
    assert.equal(JSON.parse(incoming.getString('data')).workState, 'working');
});

test('client building update cannot create an unpaid fleet', () => {
    const env = setup();
    const incoming = record({id: 'station', buildingId: 7980021,
        data: JSON.stringify({busStation: {fleet: {city: 5}}, workState: 'idle'})});
    env.updates[0]({record: incoming, app: env.app,
        requestInfo: () => ({body: {data: incoming.get('data')}}), next: () => {}});
    assert.equal(JSON.parse(incoming.getString('data')).busStation, undefined);
});

test('changing a different building into a station cannot inject an unpaid fleet', () => {
    const env = setup();
    env.station.set('buildingId', 400);
    const incoming = record({id: 'station', buildingId: 7980021,
        data: JSON.stringify({busStation: {fleet: {city: 5}}})});
    env.updates[0]({record: incoming, app: env.app,
        requestInfo: () => ({body: {buildingId: 7980021, data: incoming.get('data')}}), next: () => {}});
    assert.equal(JSON.parse(incoming.getString('data')).busStation, undefined);
});

test('paid station cannot be converted into another building type by a client patch', () => {
    const env = setup();
    env.run({action: 'buy', buildingId: 'station', kind: 'city', requestId: 'abcdefghijklmnop'});
    const incoming = record({id: 'station', buildingId: 400, data: JSON.stringify({})});
    incoming.original = () => env.station;
    assert.throws(() => env.updates[0]({record: incoming, app: env.app,
        requestInfo: () => ({body: {buildingId: 400, data: '{}'}}), next: () => {}}), /BUS_STATION_TYPE_LOCKED/);
});

test('paid station type change is rejected even without a data field in the patch', () => {
    const env = setup();
    env.run({action: 'buy', buildingId: 'station', kind: 'city', requestId: 'abcdefghijklmnop'});
    const incoming = record({id: 'station', buildingId: 400, data: env.station.get('data')});
    incoming.original = () => env.station;
    assert.throws(() => env.updates[0]({record: incoming, app: env.app,
        requestInfo: () => ({body: {buildingId: 400}}), next: () => {}}), /BUS_STATION_TYPE_LOCKED/);
});

test('legacy station can buy when its health lives in data JSON', () => {
    const env = setup();
    env.station.set('hp', 0);
    env.station.set('data', JSON.stringify({hp: 5000}));
    const result = env.run({action: 'buy', buildingId: 'station', kind: 'city', requestId: 'abcdefghijklmnop'});
    assert.equal(result.fleet.city, 1);
});

test('client building create cannot inject a paid fleet', () => {
    const env = setup();
    const incoming = record({id: 'new', buildingId: 7980021, data: JSON.stringify({busStation: {fleet: {city: 999}}})});
    env.creates[0]({record: incoming, next: () => {}});
    assert.equal(JSON.parse(incoming.getString('data')).busStation, undefined);
});

test('client create cannot preinstall a paid fleet on another building type', () => {
    const env = setup();
    const incoming = record({id: 'new', buildingId: 400, data: JSON.stringify({busStation: {fleet: {city: 999}}})});
    env.creates[0]({record: incoming, next: () => {}});
    assert.equal(JSON.parse(incoming.getString('data')).busStation, undefined);
});
