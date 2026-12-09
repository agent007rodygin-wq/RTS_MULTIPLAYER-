import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { boatDrawThreshold } from '../../src/game/fishing-boats/fishingBoatLayers.js';

test('boats share depth order with scenery, including bridges', () => {
    assert.equal(boatDrawThreshold(1, 20), -Infinity); // river shoreline
    assert.equal(boatDrawThreshold(0, 20), -Infinity); // road/ground
    assert.equal(boatDrawThreshold(2, 20), 20); // ordinary scenery
    assert.equal(boatDrawThreshold(2, 20), 20); // bridge
});

test('world renderer inserts boats by depth before bridge decks', () => {
    const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
    assert.match(source, /boatDrawQueue\.drawUntil\(boatDrawThreshold\(groundLayer, depth\)\)/);
});
