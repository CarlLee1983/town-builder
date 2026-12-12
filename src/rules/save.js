import { SAVE_VERSION, MAX_LEVEL } from './tuning.js';
import { KIND, TERRAIN } from './kinds.js';
import { LAYERS } from './state.js';
import { CELL_COUNT } from './grid.js';

// 逐格的合法範圍 [最小, 最大]，值一律要是整數
const CELL_RULES = {
  terrain: [0, Object.keys(TERRAIN).length - 1],
  kind: [0, Object.keys(KIND).length - 1],
  level: [0, MAX_LEVEL],
  burn: [0, Infinity],
  sick: [0, Infinity],
};

const NUMBER_FIELDS = ['seed', 'day', 'money', 'rng', 'lastDisasterDay'];

export function encodeSave(state) {
  return JSON.stringify({ v: SAVE_VERSION, state });
}

// 讀不回來就丟出帶原因的錯誤，由呼叫端顯示給玩家，不默默吞掉。
export function decodeSave(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`存檔內容不是有效的 JSON：${e.message}`);
  }
  if (!data || typeof data !== 'object' || !data.state || typeof data.state !== 'object') {
    throw new Error('存檔格式不正確');
  }
  if (data.v !== SAVE_VERSION) throw new Error(`存檔版本 ${data.v} 與遊戲版本 ${SAVE_VERSION} 不相容`);
  const s = data.state;
  for (const layer of LAYERS) {
    if (!Array.isArray(s[layer]) || s[layer].length !== CELL_COUNT) throw new Error(`存檔欄位 ${layer} 長度不正確`);
  }
  for (const [layer, [min, max]] of Object.entries(CELL_RULES)) {
    const bad = s[layer].findIndex((v) => !Number.isInteger(v) || v < min || v > max);
    if (bad !== -1) throw new Error(`存檔欄位 ${layer} 第 ${bad} 格的值 ${JSON.stringify(s[layer][bad])} 不合法`);
  }
  for (const field of NUMBER_FIELDS) {
    if (typeof s[field] !== 'number' || !Number.isFinite(s[field])) throw new Error(`存檔欄位 ${field} 不是數字`);
  }
  if (!Array.isArray(s.milestones)) throw new Error('存檔欄位 milestones 不是陣列');
  if (typeof s.relaxed !== 'boolean') throw new Error('存檔欄位 relaxed 不是布林值');
  return s;
}
