// 按鍵 → 動作，純函式：數字鍵選目前分類的第 n 個工具、Q／E 切換前後分類、Esc 取消工具。
// 字母用實體按鍵（code），輸入法開著時 key 不是字母；數字鍵用 key，主鍵盤與數字鍵盤都算。
export function keyAction({ key, code, ctrlKey, metaKey, altKey }) {
  if (ctrlKey || metaKey || altKey) return null;
  if (key === 'Escape') return { type: 'cancel' };
  if (code === 'KeyQ') return { type: 'category', step: -1 };
  if (code === 'KeyE') return { type: 'category', step: 1 };
  if (/^[1-9]$/.test(key)) return { type: 'tool', n: Number(key) };
  return null;
}

// 空白鍵暫停（按住可拖曳平移）；其餘按鍵交給 keyAction，選單開著時不處理。
export function bindKeys(scene, { controls, isLocked, selectToolNumber, shiftCategory, togglePause, cancelTool }) {
  const kb = scene.input.keyboard;
  let mapSpace = false;
  kb.on('keydown', (event) => {
    if (event.repeat || isLocked()) return;
    if (event.code === 'Space') {
      if (event.target?.tagName === 'BUTTON') return;
      mapSpace = true;
      event.preventDefault();
      controls.setSpace(true);
      return;
    }
    const action = keyAction(event);
    if (action?.type === 'cancel') cancelTool();
    else if (action?.type === 'category') shiftCategory(action.step);
    else if (action?.type === 'tool') selectToolNumber(action.n);
  });
  kb.on('keyup', (event) => {
    if (event.code !== 'Space' || !mapSpace) return;
    mapSpace = false;
    controls.setSpace(false);
    const dragged = controls.consumeSpaceDrag();
    if (isLocked()) return;
    event.preventDefault();
    if (!dragged) togglePause();
  });
}
