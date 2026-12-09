import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const entry = fileURLToPath(new URL('../../src/game/buildings/pavementAutotile.ts', import.meta.url));
const built = esbuild.buildSync({ entryPoints: [entry], bundle: true, platform: 'node',
    format: 'esm', write: false }).outputFiles[0].text;
const pavement = await import(`data:text/javascript,${encodeURIComponent(built)}`);

test('every pavement tile with an upright lantern has a repaint geometry', () => {
    for (const url of pavement.PAVEMENT_TILES_BY_MASK) {
        const geometry = pavement.getPavementLanternGeometry(url);
        assert.equal(Boolean(geometry), pavement.pavementSpriteHasOverhang(url), url);
        if (geometry) {
            assert.ok(geometry.centerX >= 24 && geometry.centerX <= 217, url);
            assert.ok(geometry.topY >= 0 && geometry.topY + 139 <= 229, url);
        }
    }
});
