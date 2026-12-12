// 極簡的 DOM 建立函式：on 開頭的屬性是事件，class 設 className，其餘是 attribute。
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else el.setAttribute(key, value);
  }
  el.append(...children);
  return el;
}

// 滑鼠或觸控使用後釋放焦點，讓玩家能繼續用空白鍵暫停。
export function onPress(button, handler) {
  button.addEventListener('click', (event) => {
    if (event.detail > 0) button.blur();
    handler(event);
  });
  return button;
}
