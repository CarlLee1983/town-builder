import { DAYS_PER_MONTH, MONTHS_PER_YEAR } from './tuning.js';

export function formatDate(day) {
  const perYear = DAYS_PER_MONTH * MONTHS_PER_YEAR;
  return {
    year: Math.floor(day / perYear) + 1,
    month: Math.floor((day % perYear) / DAYS_PER_MONTH) + 1,
    dayOfMonth: (day % DAYS_PER_MONTH) + 1,
  };
}
