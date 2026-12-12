import { SAVE_KEY } from './rules/tuning.js';
import { encodeSave, decodeSave } from './rules/save.js';

// 瀏覽器端的存取；失敗一律丟出錯誤，讓呼叫端告訴玩家。
export function hasSave() {
  return localStorage.getItem(SAVE_KEY) !== null;
}

export function saveGame(state) {
  localStorage.setItem(SAVE_KEY, encodeSave(state));
}

export function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw === null) throw new Error('找不到存檔');
  return decodeSave(raw);
}
