import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from './toolGroups.js';
import { TOOLS } from '../rules/tools.js';

test('HUD、顧問、地圖與工具列不使用系統表情符號', () => {
  for (const file of ['hud', 'advisorPanel', 'mapControls', 'toolbar', 'toolGroups']) {
    const source = readFileSync(new URL(`./${file}.js`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /[\p{Extended_Pictographic}\uFE0F]/u, file);
  }
});

test('每個工具與分類都有獨立的向量圖示', async () => {
  const { iconUrl } = await import('./icons.js');
  const ids = [...TOOLS, ...CATEGORIES].map(({ id }) => id);
  const urls = ids.map(iconUrl);
  for (const url of urls) assert.match(decodeURIComponent(url), /<path d="M[^"]+"/);
  assert.equal(new Set(urls).size, ids.length);
});
