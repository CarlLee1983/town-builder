import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindKeys, keyAction } from './keys.js';

const press = (key, code = key, mods = {}) => keyAction({ key, code, ctrlKey: false, metaKey: false, altKey: false, ...mods });

test('數字鍵 1–9 選目前分類的第 n 個工具', () => {
  assert.deepEqual(press('1', 'Digit1'), { type: 'tool', n: 1 });
  assert.deepEqual(press('9', 'Digit9'), { type: 'tool', n: 9 });
  assert.equal(press('0', 'Digit0'), null);
});

test('Q 切到前一個分類、E 切到後一個', () => {
  assert.deepEqual(press('q', 'KeyQ'), { type: 'category', step: -1 });
  assert.deepEqual(press('e', 'KeyE'), { type: 'category', step: 1 });
  // 輸入法開著時 key 不是字母，要靠實體按鍵
  assert.deepEqual(press('Process', 'KeyE'), { type: 'category', step: 1 });
});

test('Esc 取消工具；其他按鍵與帶修飾鍵的組合不處理', () => {
  assert.deepEqual(press('Escape', 'Escape'), { type: 'cancel' });
  assert.equal(press('a', 'KeyA'), null);
  assert.equal(press('q', 'KeyQ', { metaKey: true }), null);
  assert.equal(press('1', 'Digit1', { ctrlKey: true }), null);
});

test('按鈕取得焦點時，空白鍵交給按鈕，回到地圖後才切換時間', () => {
  const events = {};
  const keyboard = { on: (name, fn) => { events[name] = fn; } };
  let pauses = 0;
  const controls = { setSpace() {}, consumeSpaceDrag: () => false };
  bindKeys({ input: { keyboard } }, { controls, isLocked: () => false, togglePause: () => pauses++ });
  function pressSpace(tagName) {
    const event = { code: 'Space', target: { tagName }, preventDefault() { this.prevented = true; } };
    events.keydown(event);
    events.keyup(event);
    return Boolean(event.prevented);
  }
  assert.equal(pressSpace('BUTTON'), false);
  assert.equal(pauses, 0);
  assert.equal(pressSpace('BODY'), true);
  assert.equal(pauses, 1);
});
