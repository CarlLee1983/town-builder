import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPreview } from '../rules/preview.js';
import { createPreviewSession } from './previewSession.js';

const NO_WAIT = () => Promise.resolve();

function harness(options = {}) {
  const renders = [];
  let seed = 40;
  const session = createPreviewSession((view) => renders.push(view), {
    newSeed: () => ++seed,
    yieldToDisplay: NO_WAIT,
    ...options,
  });
  return { session, renders, view: () => renders.at(-1) };
}

test('保留各類型最後顯示的地圖，正式開局後清除預覽', async () => {
  const { session, view } = harness();
  const initial = session.open();
  assert.deepEqual(view(), { type: 'river', preview: null, busy: true, error: false, canUseBackup: false });
  assert.equal(session.start(), null);
  await initial;
  const river = view().preview;

  await session.select('lake');
  const lake = view().preview;
  session.select('river');
  assert.equal(view().preview, river);
  session.select('lake');
  assert.equal(view().preview, lake);
  await session.reroll();
  const replacement = view().preview;
  assert.equal(replacement.seed, 43);
  session.leave();
  session.open();
  assert.equal(view().preview, replacement);
  session.select('river');
  assert.equal(view().preview, river);
  session.select('lake');
  assert.equal(session.start(), replacement);
  await session.open();
  assert.equal(view().type, 'river');
  assert.equal(view().preview.seed, 44);
});

test('連續淘汰 16 張湖區後，只能由玩家選擇重試或查看備用地圖', async () => {
  let rejected = 0;
  const { session, view } = harness({
    buildCandidate(type, seed) {
      if (type === 'lake') {
        rejected++;
        return null;
      }
      return buildPreview(type, seed);
    },
  });
  await session.open();
  await session.select('lake');
  assert.equal(rejected, 16);
  assert.deepEqual(view(), { type: 'lake', preview: null, busy: false, error: true, canUseBackup: true });
  assert.equal(session.start(), null);
  await session.retry();
  assert.equal(rejected, 32);
  assert.equal(view().preview, null);

  const showing = session.useBackup();
  assert.equal(session.start(), null);
  await showing;
  const backup = view().preview;
  assert.deepEqual(backup, { ...buildPreview('lake', 41), backup: true });
  session.select('river');
  session.select('lake');
  assert.equal(session.start(), backup);
});

test('無合格備用圖時，只呈現失敗與重試，例外不會自動換圖', async () => {
  const { session, view } = harness({
    buildCandidate() {
      throw new Error('generation failed');
    },
    buildBackup: () => null,
  });
  await session.open();
  assert.deepEqual(view(), { type: 'river', preview: null, busy: false, error: true, canUseBackup: false });
  session.useBackup();
  assert.equal(session.start(), null);
  await session.select('lake');
  assert.deepEqual(view(), { type: 'lake', preview: null, busy: false, error: true, canUseBackup: false });
});

function clock() {
  let time = 0;
  const pending = new Map();
  return {
    now: () => time,
    schedule(task, delay) {
      const id = Symbol();
      pending.set(id, { task, at: time + delay });
      return id;
    },
    cancelSchedule: (id) => pending.delete(id),
    advance(ms, runTimers = true) {
      time += ms;
      if (!runTimers) return;
      for (const [id, { task, at }] of pending) {
        if (at > time) continue;
        pending.delete(id);
        task();
      }
    },
  };
}

function deferred() {
  let resolve;
  const result = new Promise((finish) => { resolve = finish; });
  return { result, resolve };
}

test('換圖逾時立即恢復開始，較晚完成的結果不能改變預覽', async () => {
  const time = clock();
  const late = deferred();
  const { session, renders, view } = harness({
    ...time,
    buildCandidate(type, seed) {
      return seed === 43 ? late.result : buildPreview(type, seed);
    },
  });
  await session.open();
  await session.select('lake');
  const original = view().preview;
  const reroll = session.reroll();
  await Promise.resolve();
  assert.equal(view().preview, original);
  assert.equal(view().busy, true);
  assert.equal(session.start(), null);

  time.advance(1999);
  assert.equal(view().busy, true);
  time.advance(1);
  assert.deepEqual(view(), { type: 'lake', preview: original, busy: false, error: true, canUseBackup: false });
  assert.equal(session.start(), original);

  const afterStart = renders.length;
  late.resolve(buildPreview('lake', 43));
  await reroll;
  assert.equal(renders.length, afterStart);
});

test('在繪製時耗盡時限的候選圖不會取代原圖', async () => {
  const time = clock();
  let view;
  let shouldExpire = false;
  let drawn;
  let seed = 40;
  const session = createPreviewSession((next) => {
    view = next;
    if (shouldExpire && next.preview?.seed === 42) {
      drawn = next.preview;
      time.advance(2000, false);
      shouldExpire = false;
    }
  }, { ...time, newSeed: () => ++seed, yieldToDisplay: NO_WAIT });
  await session.open();
  const original = view.preview;
  shouldExpire = true;
  await session.reroll();

  assert.equal(drawn.seed, 42);
  assert.deepEqual(view, { type: 'river', preview: original, busy: false, error: true, canUseBackup: false });
  assert.equal(session.start(), original);
});

test('切換與返回會使晚到的候選失效，重新進入仍可找圖', async () => {
  const first = deferred();
  const second = deferred();
  const { session, renders, view } = harness({
    buildCandidate(type, seed) {
      if (seed === 42) return first.result;
      if (seed === 43) return second.result;
      return buildPreview(type, seed);
    },
  });
  await session.open();
  const river = view().preview;

  const switched = session.select('lake');
  await Promise.resolve();
  session.select('river');
  assert.equal(view().preview, river);
  assert.equal(view().busy, false);
  const afterSwitch = renders.length;
  first.resolve(buildPreview('lake', 42));
  await switched;
  assert.equal(renders.length, afterSwitch);

  const left = session.select('lake');
  await Promise.resolve();
  assert.equal(view().preview, null);
  session.leave();
  const afterLeave = renders.length;
  second.resolve(buildPreview('lake', 43));
  await left;
  assert.equal(renders.length, afterLeave);

  await session.open();
  assert.equal(view().type, 'lake');
  assert.equal(view().preview.seed, 44);
  session.select('river');
  assert.equal(view().preview, river);
});

test('重試成功後，逾時批次的舊結果不能取代目前預覽', async () => {
  const time = clock();
  const late = deferred();
  const { session, renders, view } = harness({
    ...time,
    buildCandidate: (type, seed) => seed === 41 ? late.result : buildPreview(type, seed),
  });
  const first = session.open();
  await Promise.resolve();
  time.advance(2000);
  assert.equal(view().error, true);
  await session.retry();
  assert.equal(view().preview.seed, 42);

  const afterRetry = renders.length;
  late.resolve(buildPreview('river', 41));
  await first;
  assert.equal(renders.length, afterRetry);
  assert.equal(session.start().seed, 42);
});
