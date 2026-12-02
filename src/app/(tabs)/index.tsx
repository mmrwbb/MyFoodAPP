import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { BarChart } from '@/components/charts/BarChart';
import { LineChart } from '@/components/charts/LineChart';
import { ActivityRings } from '@/components/RingProgress';
import { Card, ErrorBanner, Screen, StatCard, StatGrid } from '@/components/ui';
import { api } from '@/lib/api';
import { has } from '@/lib/format';
import { CHART, useTheme } from '@/lib/theme';
import { useCachedQuery } from '@/lib/useCachedQuery';

export default function DashboardScreen() {
  const t = useTheme();
  const { data, loading, refreshing, error, refresh } = useCachedQuery('daily14', () => api.daily(14));
  const days = data?.days ?? [];

  const d7 = days.slice(-7);
  const defDays = d7.filter((x) => has(x.calorie_deficit));
  const sumDef = defDays.reduce((a, b) => a + (b.calorie_deficit ?? 0), 0);
  const avgDef = defDays.length ? sumDef / defDays.length : 0;
  const avgCal = d7.length ? d7.reduce((a, b) => a + b.total_calories, 0) / d7.length : 0;
  const avgPro = d7.length ? d7.reduce((a, b) => a + b.total_protein, 0) / d7.length : 0;
  const proOk = d7.filter((x) => x.total_protein >= 130).length;
  const fatG = Math.round(Math.abs(sumDef) / 7.7);

  const restDays = d7.filter((x) => has(x.resting_energy));
  const actDays = d7.filter((x) => has(x.active_energy));
  const avgRest = restDays.length ? restDays.reduce((a, b) => a + (b.resting_energy ?? 0), 0) / restDays.length : 0;
  const avgAct = actDays.length ? actDays.reduce((a, b) => a + (b.active_energy ?? 0), 0) / actDays.length : 0;
  const avgBurn = restDays.length && actDays.length ? avgRest + avgAct : 0;

  const latestDate = days.length ? days[days.length - 1].date : '等待同步';
  const labels = days.map((x) => x.date.slice(5));
  const deficits = days.map((x) => x.calorie_deficit);

  const heroColors: [string, string, string] =
    t.mode === 'dark' ? ['#111C38', '#0F172A', '#1B1438'] : ['#1E1B4B', '#1D4ED8', '#312E81'];

  return (
    <Screen title="能量看板" subtitle={`最近更新 · ${latestDate}`} enableShare shareTitle="分享我的饮食与热量看板" refreshing={refreshing} onRefresh={refresh}>
      <ErrorBanner message={error} />
      {loading && !days.length ? (
        <View style={{ paddingVertical: 80, alignItems: 'center' }}>
          <ActivityIndicator color={t.primary} />
        </View>
      ) : (
        <>
          {/* Apple Fitness 风格能量三环 Hero */}
          <LinearGradient colors={heroColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={styles.heroRow}>
              <ActivityRings
                size={124}
                strokeWidth={11}
                gap={5}
                rings={[
                  { progress: Math.max(0, avgDef) / 600, colorStart: '#34D399', colorEnd: '#10B981' },
                  { progress: avgCal / 1800, colorStart: '#38BDF8', colorEnd: '#6366F1' },
                  { progress: avgPro / 130, colorStart: '#FBBF24', colorEnd: '#F97316' },
                ]}
              />
              <View style={styles.heroInfo}>
                <Text style={styles.heroEyebrow}>近 {d7.length} 天累计热量缺口</Text>
                <Text style={styles.heroBig}>
                  {defDays.length ? `${sumDef >= 0 ? '' : '-'}${Math.round(Math.abs(sumDef))}` : '-'}
                  <Text style={styles.heroUnit}> kcal</Text>
                </Text>
                <View style={styles.heroPill}>
                  <Text style={styles.heroPillText}>
                    {sumDef >= 0 ? `🔥 预计已燃脂 ≈ ${fatG} g` : `⚠️ 累计盈余 ≈ ${fatG} g`}
                  </Text>
                </View>

                <View style={styles.ringLegend}>
                  <View style={styles.ringLine}>
                    <View style={[styles.dot, { backgroundColor: '#34D399' }]} />
                    <Text style={styles.ringLabel}>日均缺口</Text>
                    <Text style={styles.ringVal}>{defDays.length ? `${Math.round(avgDef)} kcal` : '-'}</Text>
                  </View>
                  <View style={styles.ringLine}>
                    <View style={[styles.dot, { backgroundColor: '#38BDF8' }]} />
                    <Text style={styles.ringLabel}>日均摄入</Text>
                    <Text style={styles.ringVal}>{d7.length ? `${Math.round(avgCal)} kcal` : '-'}</Text>
                  </View>
                  <View style={styles.ringLine}>
                    <View style={[styles.dot, { backgroundColor: '#FBBF24' }]} />
                    <Text style={styles.ringLabel}>日均蛋白</Text>
                    <Text style={styles.ringVal}>{d7.length ? `${avgPro.toFixed(1)} g` : '-'}</Text>
                  </View>
                </View>
              </View>
            </View>
          </LinearGradient>

          <StatGrid>
            <StatCard
              label="日均蛋白达标"
              value={`${proOk} / ${d7.length}`}
              unit="天"
              icon="barbell"
              color={CHART.protein}
              progress={d7.length ? proOk / d7.length : 0}
              sub={`目标 ≥ 130g · 日均 ${avgPro.toFixed(1)}g`}
            />
            <StatCard
              label="日均总消耗"
              value={avgBurn ? String(Math.round(avgBurn)) : '-'}
              unit="kcal"
              icon="flame"
              color={CHART.active}
              progress={avgBurn ? avgBurn / 2600 : 0}
              sub={`静息 ${Math.round(avgRest)} + 活动 ${Math.round(avgAct)}`}
            />
            <StatCard
              label="日均静息代谢"
              value={restDays.length ? String(Math.round(avgRest)) : '-'}
              unit="kcal"
              icon="heart"
              color={CHART.resting}
              progress={avgRest ? avgRest / 2000 : 0}
              sub={`${restDays.length} 天有健康同步`}
            />
            <StatCard
              label="日均活动消耗"
              value={actDays.length ? String(Math.round(avgAct)) : '-'}
              unit="kcal"
              icon="walk"
              color={CHART.intake}
              progress={avgAct ? avgAct / 1000 : 0}
              sub={`约日均${avgDef >= 0 ? '减脂' : '增重'} ${defDays.length ? Math.round(Math.abs(avgDef) / 7.7) : '-'} g`}
            />
          </StatGrid>

          <Card title="近 14 天热量结构" subtitle="按住或左右滑动查看每日精确数据">
            {days.length ? (
              <BarChart
                labels={labels}
                height={250}
                series={[
                  { name: '静息', color: CHART.resting, data: days.map((x) => x.resting_energy), stack: 'burn', unit: ' kcal' },
                  { name: '活动', color: CHART.active, data: days.map((x) => x.active_energy), stack: 'burn', unit: ' kcal' },
                  { name: '摄入', color: CHART.intake, data: days.map((x) => x.total_calories), stack: 'intake', unit: ' kcal' },
                  {
                    name: '缺口',
                    color: CHART.deficitPos,
                    data: deficits,
                    stack: 'deficit',
                    colors: deficits.map((v) => (has(v) && v < 0 ? CHART.deficitNeg : CHART.deficitPos)),
                    unit: ' kcal',
                  },
                ]}
                refLines={[{ value: 1700, color: CHART.ref, label: '摄入参考 1700' }]}
              />
            ) : (
              <Text style={{ color: t.faint, textAlign: 'center', paddingVertical: 24 }}>暂无数据</Text>
            )}
          </Card>

          <Card title="蛋白质 & 碳水趋势" subtitle="近 14 天宏量营养素变化（g）">
            {days.length ? (
              <LineChart
                labels={labels}
                height={220}
                series={[
                  { name: '蛋白质', color: CHART.protein, data: days.map((x) => x.total_protein), fill: true, dots: true, unit: 'g' },
                  { name: '碳水', color: CHART.carbs, data: days.map((x) => x.total_carbs), dots: true, unit: 'g' },
                ]}
                refLines={[{ value: 130, color: CHART.protein, label: '蛋白目标 130g' }]}
              />
            ) : (
              <Text style={{ color: t.faint, textAlign: 'center', paddingVertical: 24 }}>暂无数据</Text>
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
  heroInfo: { flex: 1 },
  heroEyebrow: { color: 'rgba(226, 232, 240, 0.78)', fontSize: 12, fontWeight: '600' },
  heroBig: { color: '#FFFFFF', fontSize: 32, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.6, marginTop: 2 },
  heroUnit: { fontSize: 14, fontWeight: '600', color: 'rgba(226, 232, 240, 0.78)' },
  heroPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(52, 211, 153, 0.18)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    marginTop: 6,
    marginBottom: 10,
  },
  heroPillText: { color: '#6EE7B7', fontSize: 11, fontWeight: '700' },
  ringLegend: { gap: 4 },
  ringLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  ringLabel: { color: 'rgba(226, 232, 240, 0.7)', fontSize: 11, flex: 1 },
  ringVal: { color: '#F8FAFC', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
