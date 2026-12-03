import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { BarChart } from '@/components/charts/BarChart';
import { LineChart } from '@/components/charts/LineChart';
import { ActivityRings } from '@/components/RingProgress';
import { Card, ErrorBanner, Screen, StatCard, StatGrid } from '@/components/ui';
import { api, ApiError, type AppleHealthDay } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmt, has } from '@/lib/format';
import { fetchAppleHealthDays, isHealthKitSupported } from '@/lib/healthkit';
import { useTheme } from '@/lib/theme';
import { useCachedQuery } from '@/lib/useCachedQuery';

type TrendKey = 'hrv' | 'resting_heart_rate' | 'walking_heart_rate' | 'blood_oxygen' | 'steps' | 'total_energy';

const TRENDS: { key: TrendKey; label: string; unit: string; color: string }[] = [
  { key: 'hrv', label: 'HRV', unit: ' ms', color: '#A78BFA' },
  { key: 'resting_heart_rate', label: '静息心率', unit: ' bpm', color: '#FB7185' },
  { key: 'walking_heart_rate', label: '步行心率', unit: ' bpm', color: '#FBBF24' },
  { key: 'blood_oxygen', label: '血氧', unit: '%', color: '#38BDF8' },
  { key: 'steps', label: '步数', unit: ' 步', color: '#34D399' },
  { key: 'total_energy', label: '总耗能', unit: ' kcal', color: '#F97316' },
];

function fmtHM(min: number | null | undefined): string {
  if (!has(min) || min <= 0) return '-';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function sleepGrade(score: number | null | undefined): { text: string; color: string } {
  if (!has(score)) return { text: '暂无评分', color: '#94A3B8' };
  if (score >= 85) return { text: '极佳恢复', color: '#34D399' };
  if (score >= 70) return { text: '睡眠良好', color: '#38BDF8' };
  if (score >= 55) return { text: '一般状态', color: '#FBBF24' };
  return { text: '急需补觉', color: '#FB7185' };
}

export default function HealthScreen() {
  const t = useTheme();
  const { session, signOut } = useAuth();
  const { data, loading, refreshing, error, refresh } = useCachedQuery('appleHealth14', () => api.appleHealth(14));
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [trendKey, setTrendKey] = useState<TrendKey>('hrv');

  const days = data?.days ?? [];
  const latest: AppleHealthDay | null = days.length ? days[days.length - 1] : null;
  const latestSleep = useMemo(() => [...days].reverse().find((d) => has(d.sleep_total_min) && d.sleep_total_min > 0) ?? null, [days]);

  const onSyncHealthKit = async () => {
    if (!session?.token) {
      setSyncMsg({ ok: false, text: '请先登录账号' });
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSyncing(true);
    setSyncMsg(null);
    try {
      const records = await fetchAppleHealthDays(14);
      if (!records.length) {
        setSyncMsg({ ok: false, text: 'Apple 健康中暂无近 14 天数据，请检查系统「设置 → 健康 → 数据访问权限」' });
        return;
      }
      const res = await api.syncAppleHealth(records, session.token);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSyncMsg({
        ok: true,
        text: `Apple 健康已同步 ${res.synced_days} 天数据（并重算 ${res.recalculated_deficits} 天热量缺口）`,
      });
      refresh();
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (e instanceof ApiError && e.status === 401) {
        await signOut();
        return;
      }
      setSyncMsg({ ok: false, text: e instanceof Error ? e.message : '同步失败' });
    } finally {
      setSyncing(false);
    }
  };

  const hkAvailable = isHealthKitSupported();
  const activeTrend = TRENDS.find((x) => x.key === trendKey) ?? TRENDS[0];
  const labels = days.map((d) => d.date.slice(5));
  const sleepDays = days.filter((d) => has(d.sleep_total_min) && d.sleep_total_min > 0);
  const grade = sleepGrade(latestSleep?.sleep_score);

  const heroColors: [string, string, string] =
    t.mode === 'dark' ? ['#1E102E', '#0F172A', '#0B2239'] : ['#1E1B4B', '#0F172A', '#1E3A8A'];

  // 睡眠阶段占比
  const sDeep = latestSleep?.sleep_deep_min ?? 0;
  const sCore = latestSleep?.sleep_core_min ?? 0;
  const sRem = latestSleep?.sleep_rem_min ?? 0;
  const sAwake = latestSleep?.sleep_awake_min ?? 0;
  const sStageSum = Math.max(1, sDeep + sCore + sRem + sAwake);
  const sleepEff =
    latestSleep && has(latestSleep.sleep_total_min)
      ? Math.min(100, Math.round((latestSleep.sleep_total_min / Math.max(latestSleep.sleep_total_min + sAwake, latestSleep.sleep_in_bed_min ?? 0, 1)) * 100))
      : null;

  const syncControls = (
    <>
      <Pressable
        onPress={onSyncHealthKit}
        disabled={syncing}
        style={({ pressed }) => [
          styles.syncCard,
          {
            backgroundColor: t.card,
            borderColor: '#FB718555',
            opacity: syncing ? 0.7 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <LinearGradient colors={['#F43F5E', '#EC4899']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.syncIcon}>
          {syncing ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="heart" size={18} color="#fff" />}
        </LinearGradient>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: t.text }}>
            {syncing ? '正在读取 Apple 健康并同步…' : '一键同步 Apple 健康（近 14 天）'}
          </Text>
          <Text style={{ fontSize: 11, color: t.sub, marginTop: 2 }}>
            {hkAvailable ? '自动覆盖旧消耗数据并重算热量缺口' : '待通过 TestFlight 安装正式版后即可一键直读'}
          </Text>
        </View>
        <Ionicons name="sync-outline" size={20} color="#FB7185" />
      </Pressable>

      {syncMsg && (
        <View style={[styles.msgBox, { backgroundColor: syncMsg.ok ? t.goodBg : t.badBg }]}>
          <Ionicons name={syncMsg.ok ? 'checkmark-circle' : 'alert-circle'} size={16} color={syncMsg.ok ? t.green : t.red} />
          <Text style={{ fontSize: 12, fontWeight: '600', color: syncMsg.ok ? t.green : t.red, flex: 1 }}>{syncMsg.text}</Text>
        </View>
      )}
    </>
  );

  return (
    <Screen
      title="健康全景"
      subtitle={latest ? `Apple 健康 · ${latest.date}${latest.source === 'legacy' ? ' (历史数据)' : ''}` : '同步 Apple 健康获取全套指标'}
      enableShare
      shareTitle="分享我的 Apple 健康与睡眠报告"
      afterCapture={syncControls}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <ErrorBanner message={error} />

      {loading && !days.length ? (
        <View style={{ paddingVertical: 80, alignItems: 'center' }}>
          <ActivityIndicator color={t.primary} />
        </View>
      ) : !latest ? (
        <Card title="尚未同步 Apple 健康数据">
          <Text style={{ color: t.sub, fontSize: 13, lineHeight: 20 }}>
            点击下方「一键同步 Apple 健康」，授权读取步数、健身记录、站立小时、活动与静息能量、心率、HRV、血氧及睡眠分期，这里将自动呈现全景健康仪表盘。
          </Text>
        </Card>
      ) : (
        <>
          {/* Apple Watch 活力三环 Hero */}
          <LinearGradient colors={heroColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={styles.heroRow}>
              <ActivityRings
                size={124}
                strokeWidth={11}
                gap={5}
                rings={[
                  { progress: (latest.active_energy ?? 0) / 600, colorStart: '#FB7185', colorEnd: '#E11D48' },
                  { progress: (latest.exercise_minutes ?? 0) / 45, colorStart: '#4ADE80', colorEnd: '#16A34A' },
                  { progress: (latest.stand_hours ?? 0) / 12, colorStart: '#38BDF8', colorEnd: '#0284C7' },
                ]}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.heroEyebrow}>身体总耗能 · {latest.date}</Text>
                <Text style={styles.heroBig}>
                  {has(latest.total_energy) ? Math.round(latest.total_energy) : '-'}
                  <Text style={styles.heroUnit}> kcal</Text>
                </Text>
                <View style={styles.stepPill}>
                  <Ionicons name="footsteps" size={12} color="#6EE7B7" />
                  <Text style={styles.stepPillText}>
                    {has(latest.steps) ? `${latest.steps.toLocaleString()} 步` : '步数待同步'} · 静息 {has(latest.resting_energy) ? Math.round(latest.resting_energy) : '-'}
                  </Text>
                </View>

                <View style={styles.ringLegend}>
                  <View style={styles.ringLine}>
                    <View style={[styles.dot, { backgroundColor: '#FB7185' }]} />
                    <Text style={styles.ringLabel}>活动能量</Text>
                    <Text style={styles.ringVal}>{has(latest.active_energy) ? `${Math.round(latest.active_energy)} kcal` : '-'}</Text>
                  </View>
                  <View style={styles.ringLine}>
                    <View style={[styles.dot, { backgroundColor: '#4ADE80' }]} />
                    <Text style={styles.ringLabel}>健身记录</Text>
                    <Text style={styles.ringVal}>{has(latest.exercise_minutes) ? `${Math.round(latest.exercise_minutes)} 分钟` : '-'}</Text>
                  </View>
                  <View style={styles.ringLine}>
                    <View style={[styles.dot, { backgroundColor: '#38BDF8' }]} />
                    <Text style={styles.ringLabel}>站立小时</Text>
                    <Text style={styles.ringVal}>{has(latest.stand_hours) ? `${latest.stand_hours} / 12 小时` : '-'}</Text>
                  </View>
                </View>
              </View>
            </View>
          </LinearGradient>

          {/* 睡眠分析专项卡片 */}
          <Card title="睡眠质量与分期" subtitle={latestSleep ? `最近记录 · ${latestSleep.date}` : '同步 Apple 睡眠后显示评分与四阶段结构'}>
            {latestSleep ? (
              <>
                <View style={styles.sleepTop}>
                  <View style={{ alignItems: 'center', justifyContent: 'center' }}>
                    <ActivityRings
                      size={88}
                      strokeWidth={9}
                      rings={[{ progress: (latestSleep.sleep_score ?? 0) / 100, colorStart: grade.color, colorEnd: '#6366F1' }]}
                    />
                    <View style={styles.scoreCenter}>
                      <Text style={[styles.scoreNum, { color: t.text }]}>{latestSleep.sleep_score ?? '-'}</Text>
                      <Text style={{ fontSize: 10, color: t.faint }}>睡眠分</Text>
                    </View>
                  </View>

                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={[styles.sleepDur, { color: t.text }]}>{fmtHM(latestSleep.sleep_total_min)}</Text>
                      <View style={[styles.gradePill, { backgroundColor: grade.color + '22' }]}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: grade.color }}>{grade.text}</Text>
                      </View>
                    </View>
                    <Text style={{ fontSize: 12, color: t.sub }}>
                      睡眠效率 {sleepEff !== null ? `${sleepEff}%` : '-'} · 夜间清醒 {fmtHM(latestSleep.sleep_awake_min)}
                    </Text>

                    {/* 四阶段比例彩条 */}
                    <View style={[styles.stageBar, { backgroundColor: t.chip }]}>
                      <View style={{ width: `${(sDeep / sStageSum) * 100}%`, backgroundColor: '#6366F1' }} />
                      <View style={{ width: `${(sCore / sStageSum) * 100}%`, backgroundColor: '#38BDF8' }} />
                      <View style={{ width: `${(sRem / sStageSum) * 100}%`, backgroundColor: '#A78BFA' }} />
                      <View style={{ width: `${(sAwake / sStageSum) * 100}%`, backgroundColor: '#FB7185' }} />
                    </View>
                  </View>
                </View>

                <View style={styles.stageGrid}>
                  {[
                    { label: '深睡 Deep', val: latestSleep.sleep_deep_min, color: '#6366F1' },
                    { label: '核心 Core', val: latestSleep.sleep_core_min, color: '#38BDF8' },
                    { label: '快速眼动 REM', val: latestSleep.sleep_rem_min, color: '#A78BFA' },
                    { label: '清醒 Awake', val: latestSleep.sleep_awake_min, color: '#FB7185' },
                  ].map((st) => (
                    <View key={st.label} style={[styles.stageBox, { backgroundColor: t.input, borderColor: t.border }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <View style={[styles.dot, { backgroundColor: st.color }]} />
                        <Text style={{ fontSize: 11, color: t.sub }}>{st.label}</Text>
                      </View>
                      <Text style={{ fontSize: 15, fontWeight: '800', color: t.text, marginTop: 4, fontVariant: ['tabular-nums'] }}>
                        {fmtHM(st.val)}
                      </Text>
                    </View>
                  ))}
                </View>

                {sleepDays.length > 1 && (
                  <View style={{ marginTop: 14 }}>
                    <BarChart
                      labels={sleepDays.map((d) => d.date.slice(5))}
                      height={175}
                      series={[
                        {
                          name: '睡眠时长',
                          color: '#6366F1',
                          data: sleepDays.map((d) => Math.round(((d.sleep_total_min ?? 0) / 60) * 10) / 10),
                          stack: 'sl',
                          unit: ' h',
                        },
                      ]}
                      refLines={[{ value: 7.5, color: '#34D399', label: '建议 7.5h' }]}
                    />
                  </View>
                )}
              </>
            ) : (
              <Text style={{ color: t.faint, fontSize: 13, paddingVertical: 12 }}>暂无睡眠分期记录（佩戴 Apple Watch 睡眠后同步即可展示）</Text>
            )}
          </Card>

          {/* 心肺与恢复力 4 宫格 */}
          <StatGrid>
            <StatCard
              label="日均心率"
              value={has(latest.heart_rate_avg) ? String(Math.round(latest.heart_rate_avg)) : '-'}
              unit="bpm"
              icon="heart"
              color="#FB7185"
              sub={
                has(latest.resting_heart_rate)
                  ? `静息 ${Math.round(latest.resting_heart_rate)} · 范围 ${fmt(latest.heart_rate_min)}–${fmt(latest.heart_rate_max)}`
                  : '同步 Apple 健康查看'
              }
            />
            <StatCard
              label="步行平均心率"
              value={has(latest.walking_heart_rate) ? String(Math.round(latest.walking_heart_rate)) : '-'}
              unit="bpm"
              icon="walk"
              color="#FBBF24"
              sub="有氧心肺效率指标"
            />
            <StatCard
              label="心率变异性 HRV"
              value={has(latest.hrv) ? fmt(latest.hrv) : '-'}
              unit="ms"
              icon="pulse"
              color="#A78BFA"
              progress={has(latest.hrv) ? latest.hrv / 100 : undefined}
              sub={has(latest.hrv) ? (latest.hrv >= 55 ? '自主神经恢复良好' : '注意休息与压力') : '恢复力核心指标'}
            />
            <StatCard
              label="血氧饱和度"
              value={has(latest.blood_oxygen) ? fmt(latest.blood_oxygen) : '-'}
              unit="%"
              icon="water"
              color="#38BDF8"
              progress={has(latest.blood_oxygen) ? (latest.blood_oxygen - 85) / 15 : undefined}
              sub={has(latest.blood_oxygen) ? (latest.blood_oxygen >= 95 ? '正常健康区间 (≥95%)' : '偏低，请注意观察') : 'SpO₂ 监测'}
            />
          </StatGrid>

          {/* 近 14 天可切换趋势图 */}
          <Card
            title="近 14 天健康趋势"
            subtitle={`当前指标：${activeTrend.label}`}
          >
            <View style={styles.chipRow}>
              {TRENDS.map((tr) => {
                const active = tr.key === trendKey;
                return (
                  <Pressable
                    key={tr.key}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setTrendKey(tr.key);
                    }}
                    style={[
                      styles.metricChip,
                      {
                        backgroundColor: active ? tr.color : t.chip,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#fff' : t.sub }}>{tr.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {days.some((d) => has(d[trendKey])) ? (
              <LineChart
                labels={labels}
                height={215}
                series={[
                  {
                    name: activeTrend.label,
                    color: activeTrend.color,
                    data: days.map((d) => d[trendKey]),
                    fill: true,
                    dots: true,
                    width: 2.5,
                    unit: activeTrend.unit,
                  },
                ]}
              />
            ) : (
              <Text style={{ color: t.faint, textAlign: 'center', paddingVertical: 28 }}>暂无 {activeTrend.label} 历史数据，同步 Apple 健康后自动绘制</Text>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  heroEyebrow: { color: 'rgba(226, 232, 240, 0.78)', fontSize: 12, fontWeight: '600' },
  heroBig: { color: '#fff', fontSize: 32, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.6, marginTop: 2 },
  heroUnit: { fontSize: 14, fontWeight: '600', color: 'rgba(226, 232, 240, 0.78)' },
  stepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(52, 211, 153, 0.16)',
    borderColor: 'rgba(52, 211, 153, 0.3)',
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    marginTop: 6,
    marginBottom: 10,
  },
  stepPillText: { color: '#6EE7B7', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  ringLegend: { gap: 4 },
  ringLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  ringLabel: { color: 'rgba(226, 232, 240, 0.72)', fontSize: 11, flex: 1 },
  ringVal: { color: '#F8FAFC', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sleepTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  scoreCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  scoreNum: { fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  sleepDur: { fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  gradePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  stageBar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 4 },
  stageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  stageBox: { flexBasis: '47%', flexGrow: 1, borderRadius: 12, padding: 10, borderWidth: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  metricChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  syncCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  syncIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  msgBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
});
