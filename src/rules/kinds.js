// 格子上的設施種類與地形；數字會存進存檔，不要重新編號。
export const KIND = {
  NONE: 0, ROAD: 1, RES: 2, COM: 3, OFFICE: 4, IND: 5, PARK: 6, MARKET: 7, SCHOOL: 8, LIBRARY: 9,
  CLINIC: 10, HOSPITAL: 11, FIRE: 12, POLICE: 13, POWER: 14, WATER: 15, STATION: 16, CITYHALL: 17, PLAZA: 18,
};
export const TERRAIN = { GRASS: 0, WATER: 1, TREE: 2 };

export const isZone = (kind) => kind === KIND.RES || kind === KIND.COM || kind === KIND.OFFICE || kind === KIND.IND;

// 四種需求值在 demand 物件裡的鍵
export const DEMAND_KEY = { [KIND.RES]: 'R', [KIND.COM]: 'C', [KIND.OFFICE]: 'O', [KIND.IND]: 'I' };
