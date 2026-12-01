export const has = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);

/** 保留 1 位小数；整数不带小数 */
export function fmt(v: number | null | undefined): string {
  if (!has(v)) return '-';
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

export function f1(v: number | null | undefined): string {
  return has(v) ? (Math.round(v * 10) / 10).toFixed(1) : '-';
}

export function signed(v: number | null | undefined, digits = 1): string {
  if (!has(v)) return '-';
  const r = Math.round(v * 10 ** digits) / 10 ** digits;
  return (r > 0 ? '+' : '') + r.toFixed(digits);
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
export function weekday(date: string): string {
  return WEEKDAYS[new Date(date + 'T00:00:00').getDay()] ?? '';
}

export const DAY_MS = 86400000;
export const toMs = (date: string) => new Date(date + 'T00:00:00').getTime();
