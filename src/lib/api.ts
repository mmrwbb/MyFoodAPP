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

export interface OcrImagePayload {
  mime_type: string;
  data: string;
}

export interface OcrWeightResult {
  status: string;
  recognized_count: number;
  saved_count: number;
  skipped_count: number;
  records: { date: string; time: string; weight: number | null; body_fat: number | null }[];
}

export interface AppleHealthDay {
  date: string;
  steps: number | null;
  active_energy: number | null;
  resting_energy: number | null;
  total_energy: number | null;
  exercise_minutes: number | null;
  stand_hours: number | null;
  heart_rate_avg: number | null;
  heart_rate_min: number | null;
  heart_rate_max: number | null;
  resting_heart_rate: number | null;
  walking_heart_rate: number | null;
  hrv: number | null;
  blood_oxygen: number | null;
  sleep_total_min: number | null;
  sleep_deep_min: number | null;
  sleep_core_min: number | null;
  sleep_rem_min: number | null;
  sleep_awake_min: number | null;
  sleep_in_bed_min: number | null;
  sleep_score: number | null;
  source?: string;
  updated_at?: string;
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
    throw new ApiError(res.status === 401 ? msg || '登录已失效，请重新登录' : msg, res.status);
  }
  return body as T;
}

function bearer(method: string, token: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

export const api = {
  // 认证
  login: (username: string, password: string) =>
    request<{ status: string; token: string; username: string; expires_at: string; valid_days: number }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),
  me: (token: string) =>
    request<{ status: string; username: string; expires_at: string; gemini_configured: boolean }>('/api/auth/me', bearer('GET', token)),
  logout: (token: string) => request<{ status: string }>('/api/auth/logout', bearer('POST', token)),

  // 查询
  daily: (days = 14) => request<{ days: DailyDay[] }>(`/api/records/daily?days=${days}`),
  details: (days = 14) => request<{ days: DetailDay[] }>(`/api/records/details?days=${days}`),
  recordItem: (date: string) => request<unknown>(`/api/records/item/${encodeURIComponent(date)}`),
  weights: () => request<{ records: WeightRecord[] }>('/api/weight?days=0'),
  appleHealth: (days = 14) => request<{ days: AppleHealthDay[] }>(`/api/health/apple?days=${days}`),

  // 写入与删除（使用登录 Bearer Token）
  postRecord: (payload: unknown, token: string) =>
    request<{ date: string; total_calories: number; total_protein: number; total_carbs: number; calorie_deficit: number | null; item_count: number }>(
      '/api/records',
      bearer('POST', token, payload),
    ),
  postHealth: (payload: unknown, token: string) =>
    request<{ date: string; total_burned: number; calorie_deficit: number | null }>('/api/health', bearer('POST', token, payload)),
  syncAppleHealth: (days: AppleHealthDay[], token: string) =>
    request<{ status: string; synced_days: number; recalculated_deficits: number }>('/api/health/apple', bearer('POST', token, { days })),
  postWeight: (payload: unknown, token: string) =>
    request<{ count: number; latest: string; latest_weight: number }>('/api/weight', bearer('POST', token, payload)),
  ocrWeight: (images: OcrImagePayload[], token: string, autoSave = true) =>
    request<OcrWeightResult>('/api/weight/ocr', bearer('POST', token, { images, auto_save: autoSave })),

  deleteRecord: (date: string, token: string) =>
    request<unknown>(`/api/records/item/${encodeURIComponent(date)}`, bearer('DELETE', token)),
  deleteWeight: (date: string, time: string, token: string) =>
    request<unknown>(`/api/weight/${encodeURIComponent(date)}/${encodeURIComponent(time)}`, bearer('DELETE', token)),
};
