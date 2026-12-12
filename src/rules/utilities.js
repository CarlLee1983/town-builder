import { UTILITY } from './tuning.js';

// 這個等級的建築升一級會超出哪些全域水電容量。totals 是 { powerSupply, powerDemand, waterSupply, waterDemand }：
// 統計與 growZones 逐格累計的用量都是這個形狀，所以各處共用同一個判斷。
// 回傳 'no_power'、'no_water' 的陣列（缺電在前），可以升就是空陣列。
export function utilityBlockers(totals, level) {
  const to = level + 1;
  if (to < UTILITY.minLevel) return [];
  const blocked = [];
  if (totals.powerDemand + UTILITY.power[to] - UTILITY.power[level] > totals.powerSupply) blocked.push('no_power');
  if (totals.waterDemand + UTILITY.water[to] - UTILITY.water[level] > totals.waterSupply) blocked.push('no_water');
  return blocked;
}

// 只要最優先的原因：null（可以升）、'no_power' 或 'no_water'
export const utilityBlocker = (totals, level) => utilityBlockers(totals, level)[0] ?? null;
