// 工具列的分類與「新」標記：純邏輯，不碰 DOM。
import { TOOLS } from '../rules/tools.js';
import { isToolUnlocked } from '../rules/milestones.js';

// 頁籤順序；id 對應 tool.group。拆除（group 'edit'）不在分類裡，工具列固定顯示它。
export const CATEGORIES = [
  { id: 'zone', name: '分區' },
  { id: 'civic', name: '民生' },
  { id: 'safety', name: '安全' },
  { id: 'infra', name: '基礎建設' },
  { id: 'landmark', name: '地標' },
];

// 自由建設從道路開始，其餘開局可由教學或顧問切換到對應分類
export const DEFAULT_CATEGORY = 'infra';

export const EDIT_TOOL = TOOLS.find((t) => t.group === 'edit');

export const toolsInCategory = (categoryId) => TOOLS.filter((t) => t.group === categoryId);

export function categoryOf(toolId) {
  const { group } = TOOLS.find((t) => t.id === toolId);
  return CATEGORIES.some((c) => c.id === group) ? group : null;
}

export function shiftCategory(current, step) {
  const n = CATEGORIES.length;
  const from = CATEGORIES.findIndex((c) => c.id === current);
  return CATEGORIES[(from + step + n) % n].id;
}

// 記住看過哪些工具已解鎖：第一次看到的狀態（新局、讀檔）是基準，不標新；
// 之後才解鎖的工具讓所屬分類標「新」，玩家打開那一頁（dismiss）就消掉。
export function createUnlockTracker() {
  let known = null;
  const fresh = new Set();
  return {
    reset() {
      known = null;
      fresh.clear();
    },
    update(state) {
      const unlocked = TOOLS.filter((t) => isToolUnlocked(state, t)).map((t) => t.id);
      if (known === null) {
        known = new Set(unlocked);
        return;
      }
      for (const id of unlocked) {
        if (known.has(id)) continue;
        known.add(id);
        const category = categoryOf(id);
        if (category) fresh.add(category);
      }
    },
    freshCategories: () => fresh,
    dismiss: (categoryId) => fresh.delete(categoryId),
  };
}
