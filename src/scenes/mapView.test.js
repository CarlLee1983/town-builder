import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankState, put } from '../rules/fixtures.js';
import { idx } from '../rules/grid.js';
import { KIND } from '../rules/kinds.js';
import MapView from './mapView.js';

test('疫病圖示隨住宅升級移到新屋頂，著火時疊圖回到格子底部', () => {
  const heights = { bld_r_1: 52, bld_r_3: 75 };
  const images = [];
  const scene = {
    add: {
      image(x, y, key) {
        const image = {
          x, y, visible: true,
          setTexture(key) { this.key = key; this.height = heights[key] ?? 32; return this; },
          setOrigin(x, y) { this.origin = [x, y]; return this; },
          setVisible(visible) { this.visible = visible; return this; },
          setDepth() { return this; },
          setScale() { return this; },
        };
        images.push(image.setTexture(key));
        return image;
      },
    },
  };
  const map = new MapView(scene);
  const cell = idx(5, 5);
  const home = put(blankState(), [[5, 5, KIND.RES, 1]]);
  home.sick[cell] = 1;
  map.sync(home, false);
  const badge = images.find(({ key, visible }) => key === 'sick' && visible);
  assert.deepEqual([badge.x, badge.y, badge.origin], [0, 124, [0.5, 1]]);

  const upgraded = put(home, [[5, 5, KIND.RES, 3]]);
  map.sync(upgraded, false);
  assert.equal(badge.key, 'sick');
  assert.equal(badge.y, 101);

  upgraded.burn[cell] = 1;
  map.sync(upgraded, false);
  assert.deepEqual([badge.key, badge.y, badge.origin], ['flame_0', 176, [0.5, 1]]);
});

test('查看選址只淡化遮住空地的前排建築，離開後恢復', () => {
  const image = (x, y) => ({
    x, y, visible: true, alpha: 1, height: 75,
    setOrigin() { return this; },
    setDepth() { return this; },
    setVisible(v) { this.visible = v; return this; },
    setTexture() { return this; },
    setScale() { return this; },
  });
  const map = new MapView({ add: { image } });
  map.sync(put(blankState(), [[6, 6, KIND.RES, 3], [4, 4, KIND.RES, 3], [9, 9, KIND.RES, 3]]), false);
  const front = map.top[idx(6, 6)];
  map.revealSite({ x: 5, y: 5 });
  assert.ok(front.alpha < 0.5 && front.alpha > 0);
  assert.equal(map.top[idx(4, 4)].alpha, 1);
  assert.equal(map.top[idx(9, 9)].alpha, 1);
  map.revealSite(null);
  assert.equal(front.alpha, 1);
});
