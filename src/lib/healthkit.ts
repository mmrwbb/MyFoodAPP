import { Platform } from 'react-native';

import type { AppleHealthDay } from './api';

type HKModule = typeof import('@kingstinct/react-native-healthkit');

function loadHK(): HKModule | null {
  if (Platform.OS !== 'ios') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@kingstinct/react-native-healthkit') as HKModule;
  } catch {
    return null;
  }
}

export function isHealthKitSupported(): boolean {
  const hk = loadHK();
  if (!hk) return false;
  try {
    return hk.isHealthDataAvailable();
  } catch {
    return false;
  }
}

function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

/** 合并重叠的时间区间，避免 Apple Watch 与 iPhone 同时记录睡眠导致重复累加 */
function mergedMinutes(intervals: [number, number][]): number {
  if (!intervals.length) return 0;
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  let totalMs = 0;
  let [curStart, curEnd] = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const [s, e] = sorted[i];
    if (s <= curEnd) {
      curEnd = Math.max(curEnd, e);
    } else {
      totalMs += Math.max(0, curEnd - curStart);
      curStart = s;
      curEnd = e;
    }
  }
  totalMs += Math.max(0, curEnd - curStart);
  return Math.round((totalMs / 60000) * 10) / 10;
}

function calcSleepScore(day: AppleHealthDay): number | null {
  if (!day.sleep_total_min || day.sleep_total_min <= 0) return null;
  const total = day.sleep_total_min;
  const durScore = total >= 420 && total <= 540 ? 50 : total < 420 ? Math.max(0, (50 * total) / 420) : Math.max(30, 50 - (total - 540) * 0.08);
  const hasStages = (day.sleep_deep_min ?? 0) > 0 || (day.sleep_rem_min ?? 0) > 0;
  const stageScore = hasStages
    ? Math.min(15, (((day.sleep_deep_min ?? 0) / total) / 0.18) * 15) + Math.min(15, (((day.sleep_rem_min ?? 0) / total) / 0.22) * 15)
    : 22;
  const awake = day.sleep_awake_min ?? 0;
  const denom = Math.max(total + awake, day.sleep_in_bed_min ?? 0, total);
  const eff = denom > 0 ? total / denom : 1;
  const effScore = Math.min(20, Math.max(0, ((eff - 0.65) / 0.3) * 20));
  return Math.round(Math.max(0, Math.min(100, durScore + stageScore + effScore)));
}

function emptyDay(date: string): AppleHealthDay {
  return {
    date,
    steps: null,
    active_energy: null,
    resting_energy: null,
    total_energy: null,
    exercise_minutes: null,
    stand_hours: null,
    heart_rate_avg: null,
    heart_rate_min: null,
    heart_rate_max: null,
    resting_heart_rate: null,
    walking_heart_rate: null,
    hrv: null,
    blood_oxygen: null,
    sleep_total_min: null,
    sleep_deep_min: null,
    sleep_core_min: null,
    sleep_rem_min: null,
    sleep_awake_min: null,
    sleep_in_bed_min: null,
    sleep_score: null,
    source: 'apple_health',
  };
}

/** 授权并从原生 Apple HealthKit 拉取近 N 天全部核心健康指标 */
export async function fetchAppleHealthDays(days = 14): Promise<AppleHealthDay[]> {
  const hk = loadHK();
  if (!hk || !hk.isHealthDataAvailable()) {
    throw new Error('当前环境不支持原生 Apple 健康读取（需通过开发者账号 TestFlight 安装）');
  }

  const readTypes = [
    'HKQuantityTypeIdentifierStepCount',
    'HKQuantityTypeIdentifierActiveEnergyBurned',
    'HKQuantityTypeIdentifierBasalEnergyBurned',
    'HKQuantityTypeIdentifierAppleExerciseTime',
    'HKQuantityTypeIdentifierHeartRate',
    'HKQuantityTypeIdentifierRestingHeartRate',
    'HKQuantityTypeIdentifierWalkingHeartRateAverage',
    'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
    'HKQuantityTypeIdentifierOxygenSaturation',
    'HKCategoryTypeIdentifierAppleStandHour',
    'HKCategoryTypeIdentifierSleepAnalysis',
    'HKActivitySummaryTypeIdentifier',
  ] as const;

  await hk.requestAuthorization({ toRead: readTypes });

  const now = new Date();
  const anchor = startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1)));
  const endDate = now;
  const dateFilter = { startDate: anchor, endDate };
  const dailyInterval = { day: 1 };

  // 初始化连续 N 天骨架
  const map = new Map<string, AppleHealthDay>();
  for (let i = 0; i < days; i++) {
    const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + i);
    const key = localDateKey(d);
    map.set(key, emptyDay(key));
  }
  const get = (d?: Date) => (d ? map.get(localDateKey(d)) : undefined);

  const safe = <T,>(p: Promise<T>, fallback: T): Promise<T> => p.catch(() => fallback);

  const [
    stepsCol,
    activeCol,
    basalCol,
    exerciseCol,
    hrCol,
    rhrCol,
    walkHrCol,
    hrvCol,
    spo2Col,
    summaries,
    standSamples,
    sleepSamples,
  ] = await Promise.all([
    safe(hk.queryStatisticsCollectionForQuantity('HKQuantityTypeIdentifierStepCount', ['cumulativeSum'], anchor, dailyInterval, { filter: { date: dateFilter }, unit: 'count' }), []),
    safe(hk.queryStatisticsCollectionForQuantity('HKQuantityTypeIdentifierActiveEnergyBurned', ['cumulativeSum'], anchor, dailyInterval, { filter: { date: dateFilter }, unit: 'kcal' }), []),
    safe(hk.queryStatisticsCollectionForQuantity('HKQuantityTypeIdentifierBasalEnergyBurned', ['cumulativeSum'], anchor, dailyInterval, { filter: { date: dateFilter }, unit: 'kcal' }), []),
    safe(hk.queryStatisticsCollectionForQuantity('HKQuantityTypeIdentifierAppleExerciseTime', ['cumulativeSum'], anchor, dailyInterval, { filter: { date: dateFilter }, unit: 'min' }), []),
    safe(hk.queryStatisticsCollectionForQuantity('HKQuantityTypeIdentifierHeartRate', ['discreteAverage', 'discreteMin', 'discreteMax'], anchor, dailyInterval, { filter: { date: dateFilter }, unit: 'count/min' }), []),
    safe(hk.queryStatisticsCollectionForQuantity('HKQuantityTypeIdentifierRestingHeartRate', ['discreteAverage'], anchor, dailyInterval, { filter: { date: dateFilter }, unit: 'count/min' }), []),
    safe(hk.queryStatisticsCollectionForQuantity('HKQuantityTypeIdentifierWalkingHeartRateAverage', ['discreteAverage'], anchor, dailyInterval, { filter: { date: dateFilter }, unit: 'count/min' }), []),
    safe(hk.queryStatisticsCollectionForQuantity('HKQuantityTypeIdentifierHeartRateVariabilitySDNN', ['discreteAverage'], anchor, dailyInterval, { filter: { date: dateFilter }, unit: 'ms' }), []),
    safe(hk.queryStatisticsCollectionForQuantity('HKQuantityTypeIdentifierOxygenSaturation', ['discreteAverage'], anchor, dailyInterval, { filter: { date: dateFilter }, unit: '%' }), []),
    safe(hk.queryActivitySummary({ date: dateFilter }), []),
    safe(hk.queryCategorySamples('HKCategoryTypeIdentifierAppleStandHour', { filter: { date: dateFilter }, limit: 0 }), []),
    // 睡眠向前多取 18 小时，确保第一天早上的夜间睡眠完整纳入
    safe(
      hk.queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', {
        filter: { date: { startDate: new Date(anchor.getTime() - 18 * 3600000), endDate } },
        limit: 0,
      }),
      [],
    ),
  ]);

  for (const r of stepsCol) {
    const rec = get(r.startDate);
    if (rec && r.sumQuantity) rec.steps = Math.round(r.sumQuantity.quantity);
  }
  for (const r of activeCol) {
    const rec = get(r.startDate);
    if (rec && r.sumQuantity) rec.active_energy = Math.round(r.sumQuantity.quantity * 10) / 10;
  }
  for (const r of basalCol) {
    const rec = get(r.startDate);
    if (rec && r.sumQuantity) rec.resting_energy = Math.round(r.sumQuantity.quantity * 10) / 10;
  }
  for (const r of exerciseCol) {
    const rec = get(r.startDate);
    if (rec && r.sumQuantity) rec.exercise_minutes = Math.round(r.sumQuantity.quantity * 10) / 10;
  }
  for (const r of hrCol) {
    const rec = get(r.startDate);
    if (!rec) continue;
    if (r.averageQuantity) rec.heart_rate_avg = Math.round(r.averageQuantity.quantity * 10) / 10;
    if (r.minimumQuantity) rec.heart_rate_min = Math.round(r.minimumQuantity.quantity * 10) / 10;
    if (r.maximumQuantity) rec.heart_rate_max = Math.round(r.maximumQuantity.quantity * 10) / 10;
  }
  for (const r of rhrCol) {
    const rec = get(r.startDate);
    if (rec && r.averageQuantity) rec.resting_heart_rate = Math.round(r.averageQuantity.quantity * 10) / 10;
  }
  for (const r of walkHrCol) {
    const rec = get(r.startDate);
    if (rec && r.averageQuantity) rec.walking_heart_rate = Math.round(r.averageQuantity.quantity * 10) / 10;
  }
  for (const r of hrvCol) {
    const rec = get(r.startDate);
    if (rec && r.averageQuantity) rec.hrv = Math.round(r.averageQuantity.quantity * 10) / 10;
  }
  for (const r of spo2Col) {
    const rec = get(r.startDate);
    if (rec && r.averageQuantity) {
      const q = r.averageQuantity.quantity;
      rec.blood_oxygen = Math.round((q <= 1.0 ? q * 100 : q) * 10) / 10;
    }
  }

  // ActivitySummary 权威补充活动三环（活动能量、锻炼分钟、站立小时）
  for (const s of summaries) {
    const dc = s.dateComponents;
    if (!dc?.year || !dc?.month || !dc?.day) continue;
    const key = `${dc.year}-${String(dc.month).padStart(2, '0')}-${String(dc.day).padStart(2, '0')}`;
    const rec = map.get(key);
    if (!rec) continue;
    if (s.activeEnergyBurned?.quantity) rec.active_energy = Math.round(s.activeEnergyBurned.quantity * 10) / 10;
    if (s.appleExerciseTime?.quantity !== undefined) rec.exercise_minutes = Math.round(s.appleExerciseTime.quantity * 10) / 10;
    if (s.appleStandHours?.quantity !== undefined) rec.stand_hours = Math.round(s.appleStandHours.quantity);
  }

  // 若 ActivitySummary 没有站立小时，用 AppleStandHour 样本补齐
  const standByDay = new Map<string, Set<number>>();
  for (const st of standSamples) {
    if (st.value !== hk.CategoryValueAppleStandHour.stood) continue;
    const key = localDateKey(st.startDate);
    const set = standByDay.get(key) ?? new Set<number>();
    set.add(st.startDate.getHours());
    standByDay.set(key, set);
  }
  for (const [key, hours] of standByDay.entries()) {
    const rec = map.get(key);
    if (rec && rec.stand_hours === null) rec.stand_hours = hours.size;
  }

  // 睡眠分期聚合（按结束/醒来日期归属到当天）
  type SleepBuckets = {
    deep: [number, number][];
    core: [number, number][];
    rem: [number, number][];
    awake: [number, number][];
    asleepAny: [number, number][];
    inBed: [number, number][];
  };
  const sleepMap = new Map<string, SleepBuckets>();
  for (const sl of sleepSamples) {
    const sMs = sl.startDate.getTime();
    const eMs = sl.endDate.getTime();
    if (eMs <= sMs) continue;
    // 若入睡在 18:00 后且醒来也在当晚 23:59 前，仍归属次日晨起或按醒来日归属
    const wakeKey = localDateKey(sl.endDate);
    if (!map.has(wakeKey)) continue;
    let b = sleepMap.get(wakeKey);
    if (!b) {
      b = { deep: [], core: [], rem: [], awake: [], asleepAny: [], inBed: [] };
      sleepMap.set(wakeKey, b);
    }
    const v = sl.value;
    if (v === hk.CategoryValueSleepAnalysis.asleepDeep) {
      b.deep.push([sMs, eMs]);
      b.asleepAny.push([sMs, eMs]);
    } else if (v === hk.CategoryValueSleepAnalysis.asleepCore) {
      b.core.push([sMs, eMs]);
      b.asleepAny.push([sMs, eMs]);
    } else if (v === hk.CategoryValueSleepAnalysis.asleepREM) {
      b.rem.push([sMs, eMs]);
      b.asleepAny.push([sMs, eMs]);
    } else if (v === hk.CategoryValueSleepAnalysis.asleepUnspecified) {
      b.asleepAny.push([sMs, eMs]);
    } else if (v === hk.CategoryValueSleepAnalysis.awake) {
      b.awake.push([sMs, eMs]);
    } else if (v === hk.CategoryValueSleepAnalysis.inBed) {
      b.inBed.push([sMs, eMs]);
    }
  }

  for (const [key, b] of sleepMap.entries()) {
    const rec = map.get(key);
    if (!rec) continue;
    const deep = mergedMinutes(b.deep);
    const core = mergedMinutes(b.core);
    const rem = mergedMinutes(b.rem);
    const awake = mergedMinutes(b.awake);
    const inBed = mergedMinutes(b.inBed);
    const asleep = mergedMinutes(b.asleepAny);
    if (asleep > 0 || deep + core + rem > 0) {
      rec.sleep_deep_min = deep || null;
      rec.sleep_core_min = core || null;
      rec.sleep_rem_min = rem || null;
      rec.sleep_awake_min = awake || null;
      rec.sleep_in_bed_min = inBed || null;
      rec.sleep_total_min = Math.round((asleep || deep + core + rem) * 10) / 10;
      rec.sleep_score = calcSleepScore(rec);
    }
  }

  // 汇总 total_energy 并过滤掉完全无数据的空日期
  const result: AppleHealthDay[] = [];
  for (const rec of map.values()) {
    if (rec.active_energy !== null && rec.resting_energy !== null) {
      rec.total_energy = Math.round((rec.active_energy + rec.resting_energy) * 10) / 10;
    }
    const hasAny =
      rec.steps !== null ||
      rec.active_energy !== null ||
      rec.resting_energy !== null ||
      rec.heart_rate_avg !== null ||
      rec.hrv !== null ||
      rec.blood_oxygen !== null ||
      rec.sleep_total_min !== null;
    if (hasAny) result.push(rec);
  }
  return result;
}
