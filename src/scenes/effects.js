import { KIND } from '../rules/kinds.js';
import { MAP_W } from '../rules/tuning.js';
import { cellBase, DEPTH_ON_TOP } from './iso.js';

const MAX_SMOKE = 30;
const SMOKE_EVERY_MS = 380;
const SPARK_LIFT = 30; // 閃光出現在格子上方，不要被建築擋住
// 兩張 PNG 的煙囪中心都是 (20, 3)，換算成相對於貼圖底部中心的位移。
const CHIMNEYS = { 2: [-12, -45], 3: [-12, -56] };

// 放置彈跳、升級閃光、工業冒煙。純裝飾，不影響規則。
export default class Effects {
  constructor(scene) {
    this.scene = scene;
    this.smokers = [];
    this.smokeCount = 0;
    scene.time.addEvent({ delay: SMOKE_EVERY_MS, loop: true, callback: () => this.puff() });
  }

  bounce(image) {
    image.setScale(0.6);
    this.scene.tweens.add({ targets: image, scale: 1, duration: 200, ease: 'Back.Out' });
  }

  sparkle(x, y) {
    const at = cellBase(x, y);
    const spark = this.scene.add.image(at.x, at.y - SPARK_LIFT, 'spark').setDepth(DEPTH_ON_TOP.fx).setScale(0.5);
    this.scene.tweens.add({
      targets: spark,
      scale: 1.6,
      alpha: 0,
      duration: 450,
      ease: 'Sine.Out',
      onComplete: () => spark.destroy(),
    });
  }

  // 有煙囪的工業建築（2 級以上）
  setSmokers(state) {
    this.smokers = [];
    for (let i = 0; i < state.kind.length; i++) {
      if (state.kind[i] === KIND.IND && CHIMNEYS[state.level[i]]) {
        this.smokers.push({ x: i % MAP_W, y: Math.floor(i / MAP_W), level: state.level[i] });
      }
    }
  }

  puff() {
    if (this.smokers.length === 0 || this.smokeCount >= MAX_SMOKE) return;
    const s = this.smokers[Math.floor(Math.random() * this.smokers.length)];
    const [dx, dy] = CHIMNEYS[s.level];
    const at = cellBase(s.x, s.y);
    const puff = this.scene.add.image(at.x + dx, at.y + dy, 'smoke').setDepth(DEPTH_ON_TOP.fx).setAlpha(0.85);
    this.smokeCount++;
    this.scene.tweens.add({
      targets: puff,
      y: puff.y - 26,
      x: puff.x + 5,
      alpha: 0,
      scale: 1.8,
      duration: 1500,
      onComplete: () => {
        puff.destroy();
        this.smokeCount--;
      },
    });
  }
}
