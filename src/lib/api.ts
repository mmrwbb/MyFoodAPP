export const BASE_URL = 'https://kofo.top';

export type MealKey = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEALS: { key: MealKey; label: string }[] = [
  { key: 'breakfast', label: '早餐' },
  { key: 'lunch', label: '午餐' },
  { key: 'dinner', label: '晚餐' },
  { key: 'snack', label: '加餐' },
];

export interface MacroSum {
  calories: number;
  protein: number;
  carbs: number;
}

interface DayBase {
  date: string;
  total_calories: number;
  total_protein: number;
  total_carbs: number;
  calorie_deficit: number | null;
  active_energy: number | null;
  resting_energy: number | null;
  note: string;
}

export interface DailyDay extends DayBase {
  meals: Record<MealKey, MacroSum>;
}

export interface FoodItem extends MacroSum {
  name: string;
  amount: string;
}

export interface DetailDay extends DayBase {
  meals: Record<MealKey, FoodItem[]>;
}

export interface WeightRecord {
  measured_at: string;
  date: string;
  time: string;
  weight: number;
  body_fat: number | null;
  bmi: number | null;
  note: string;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE_URL + path, init);
  } catch {
    throw new ApiError('网络连接失败，请检查网络', 0);
  }
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const d = body?.detail;
    const msg = typeof d === 'string' ? d : d ? JSON.stringify(d) : `HTTP ${res.status}`;
    throw new ApiError(res.status === 401 ? '密钥错误（Invalid API Key）' : msg, res.status);
  }
  return body as T;
}

function authed(method: string, key: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', 'X-API-Key': key },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

export const api = {
  daily: (days = 14) => request<{ days: DailyDay[] }>(`/api/records/daily?days=${days}`),
  details: (days = 14) => request<{ days: DetailDay[] }>(`/api/records/details?days=${days}`),
  recordItem: (date: string) => request<unknown>(`/api/records/item/${encodeURIComponent(date)}`),
  weights: () => request<{ records: WeightRecord[] }>('/api/weight?days=0'),

  postRecord: (payload: unknown, key: string) =>
    request<{ date: string; total_calories: number; total_protein: number; total_carbs: number; calorie_deficit: number | null; item_count: number }>(
      '/api/records',
      authed('POST', key, payload),
    ),
  postHealth: (payload: unknown, key: string) =>
    request<{ date: string; total_burned: number; calorie_deficit: number | null }>('/api/health', authed('POST', key, payload)),
  postWeight: (payload: unknown, key: string) =>
    request<{ count: number; latest: string; latest_weight: number }>('/api/weight', authed('POST', key, payload)),

  deleteRecord: (date: string, key: string) =>
    request<unknown>(`/api/records/item/${encodeURIComponent(date)}`, authed('DELETE', key)),
  deleteWeight: (date: string, time: string, key: string) =>
    request<unknown>(`/api/weight/${encodeURIComponent(date)}/${encodeURIComponent(time)}`, authed('DELETE', key)),
};
