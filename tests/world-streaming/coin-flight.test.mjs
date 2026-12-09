import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/game/juice/coinFlight.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source.replace('export function', 'function'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

test('the coin and its confirmed amount fly to different balance targets and clean up', async () => {
    const elements = [];
    const played = [];
    const run = vm.runInNewContext(`${code}\nflyCollectedCoins;`, {
        window: { innerWidth: 1000, innerHeight: 800, matchMedia: () => ({ matches: false }) },
        document: {
            body: { append() {} },
            querySelector: query => ({
                getBoundingClientRect: () => ({
                    left: query.includes('amount') ? 600 : 500, top: 20, width: 20, height: 20,
                }),
            }),
            createElement: tag => {
                const element = {
                    style: {}, append() {}, setAttribute() {}, remove() { element.removed = true; },
                    getBoundingClientRect: () => ({ width: 26 }),
                    animate(frames, options) { played.push([tag, frames.at(-1).transform, options.duration]); return { finished: Promise.resolve() }; },
                };
                elements.push(element);
                return element;
            },
        },
    });
    run({ x: 100, y: 300, size: 38 }, 70, '/coin.webp');
    assert.equal(elements[2].textContent, '70');
    assert.match(elements[1].style.cssText, /width:38px;height:38px/);
    assert.match(elements[2].style.cssText, /800 21px/);
    assert.equal(played[0][2], 1500);
    assert.equal(played[1][2], 1500);
    assert.ok(played.every(([, transform]) => !transform.includes('scale(')));
    assert.match(played[0][1], /translate\(410px,-270px\).*rotateY/);
    assert.match(played[1][1], /translate\(475px,-270px\)/);
    await Promise.resolve();
    assert.equal(elements[0].removed, true);

    run({ x: -4, y: 300, size: 15 }, 170, '/coin.webp');
    assert.match(elements[4].style.cssText, /width:32px;height:32px/);
    assert.match(elements[5].style.cssText, /800 20px/);
    assert.equal(elements[4].style.left, '16px');
});
