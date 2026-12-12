import { buildBackupPreview, buildPreview } from '../rules/preview.js';
import { PREVIEW } from '../rules/tuning.js';

function yieldForPaint() {
  return new Promise((resolve) => {
    const afterFrame = () => setTimeout(resolve, 0);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(afterFrame);
    else afterFrame();
  });
}

export function createPreviewSession(render, {
  now = () => performance.now(),
  newSeed = () => (Math.random() * 0x100000000) >>> 0,
  buildCandidate = buildPreview,
  buildBackup = buildBackupPreview,
  schedule = setTimeout,
  cancelSchedule = clearTimeout,
  yieldToDisplay = yieldForPaint,
} = {}) {
  const previews = { river: null, lake: null };
  const backups = { river: null, lake: null };
  let type = 'river';
  let visible = false;
  let error = false;
  let batch = null;

  for (const mapType of Object.keys(backups)) {
    try {
      const deadline = now() + PREVIEW.timeoutMs;
      const backup = buildBackup(mapType, () => now() < deadline);
      if (now() < deadline) backups[mapType] = backup;
    } catch {
      // 檢查失敗的備用圖不能提供給玩家。
    }
  }

  function view(preview = previews[type], busy = batch !== null) {
    return { type, preview, busy, error, canUseBackup: error && !preview && Boolean(backups[type]) };
  }

  function cancel() {
    if (batch) cancelSchedule(batch.timer);
    batch = null;
  }

  function fail(current) {
    if (batch !== current) return;
    cancel();
    error = true;
    render(view());
  }

  async function find(current, backup) {
    const canContinue = () => batch === current && now() < current.deadline;
    try {
      for (let attempt = 0; attempt < PREVIEW.candidates; attempt++) {
        await yieldToDisplay();
        if (!canContinue()) break;
        const seed = backup?.seed ?? newSeed();
        if (!backup && seed === previews[type]?.seed) continue;
        const candidate = backup ?? await buildCandidate(type, seed, canContinue);
        if (!canContinue()) break;
        if (!candidate) continue;

        // 同一畫面更新內可還原舊圖，只有完成繪製且仍在時限內才提交。
        render(view(candidate, false));
        if (!canContinue()) break;
        previews[type] = candidate;
        cancel();
        return;
      }
    } catch {
      // 生成或繪製失敗時，已顯示的圖仍可開局。
    }
    fail(current);
  }

  function begin(backup = null) {
    const current = { deadline: now() + PREVIEW.timeoutMs, timer: null };
    batch = current;
    current.timer = schedule(() => fail(current), PREVIEW.timeoutMs);
    error = false;
    render(view());
    return find(current, backup);
  }

  function showCurrent() {
    if (!previews[type]) return begin();
    render(view());
  }

  function leave() {
    visible = false;
    cancel();
    error = false;
  }

  return {
    open() {
      if (visible) return;
      visible = true;
      return showCurrent();
    },
    select(next) {
      if (!visible || next === type || !Object.hasOwn(previews, next)) return;
      cancel();
      type = next;
      error = false;
      return showCurrent();
    },
    reroll() {
      if (visible && !batch && previews[type]) return begin();
    },
    retry() {
      if (visible && !batch && error && !previews[type]) return begin();
    },
    useBackup() {
      if (visible && !batch && error && !previews[type] && backups[type]) return begin(backups[type]);
    },
    leave,
    start() {
      if (!visible || batch || !previews[type]) return null;
      const selected = previews[type];
      leave();
      previews.river = null;
      previews.lake = null;
      type = 'river';
      return selected;
    },
  };
}
