import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';

test('bus station preview opens from file without Vite or remote assets', () => {
    const html = fs.readFileSync(new URL('../preview_bus_station.html', import.meta.url), 'utf8');
    assert.doesNotMatch(html, /<script[^>]+src=/i);
    assert.doesNotMatch(html, /(?:src|href)="(?:https?:)?\//i);
    assert.match(html, /data:image\/(?:png|webp);base64,/);
    for (const tab of ['Управление', 'Улучшения', 'Автопарк', 'Персонал', 'Статистика']) {
        assert.ok(html.includes(tab), `missing ${tab}`);
    }
});

test('old bus station preview link opens the standalone preview', () => {
    const html = fs.readFileSync(new URL('../preview_bus_station_dev.html', import.meta.url), 'utf8');
    assert.match(html, /url=preview_bus_station\.html/i);
    assert.doesNotMatch(html, /src="\/src\//i);
});

test('capture preview link also opens the standalone preview', () => {
    const html = fs.readFileSync(new URL('../preview_bus_station_capture.html', import.meta.url), 'utf8');
    assert.match(html, /url=preview_bus_station\.html/i);
    assert.doesNotMatch(html, /src="\/src\//i);
});

test('verification preview link also opens the standalone preview', () => {
    const html = fs.readFileSync(new URL('../preview_bus_station_verify.html', import.meta.url), 'utf8');
    assert.match(html, /url=preview_bus_station\.html/i);
    assert.doesNotMatch(html, /src="\/src\//i);
});
