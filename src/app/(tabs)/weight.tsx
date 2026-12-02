import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { BarChart } from '@/components/charts/BarChart';
import { LineChart } from '@/components/charts/LineChart';
import { Card, ErrorBanner, Screen, Segmented, StatCard, StatGrid } from '@/components/ui';
import { api, ApiError, type OcrImagePayload, type WeightRecord } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { DAY_MS, f1, has, signed, toMs } from '@/lib/format';
import { CHART, useTheme } from '@/lib/theme';
import { useCachedQuery } from '@/lib/useCachedQuery';

const RANGES = [
  { label: '30天', value: 30 },
  { label: '90天', value: 90 },
  { label: '半年', value: 180 },
  { label: '全部', value: 0 },
];

function movingAvg(rows: WeightRecord[]): number[] {
  return rows.map((r) => {
    const t = toMs(r.date);
    const win = rows.filter((x) => {
      const xt = toMs(x.date);
      return xt <= t && xt > t - 7 * DAY_MS;
    });
    return Math.round((win.reduce((a, b) => a + b.weight, 0) / win.length) * 100) / 100;
  });
}

function weekKey(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - (day - 1));
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${dd}`;
}

export default function WeightScreen() {
  const t = useTheme();
  const { session, signOut } = useAuth();
  const [range, setRange] = useState(90);
  const [uploading, setUploading] = useState(false);
  const [ocrMsg, setOcrMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const { data, loading, refreshing, error, refresh } = useCachedQuery('weights', () => api.weights());
  const all = data?.records ?? [];

  const rows = useMemo(() => {
    if (!range || !all.length) return all;
    const lastMs = toMs(all[all.length - 1].date);
    return all.filter((r) => toMs(r.date) >= lastMs - (range - 1) * DAY_MS);
  }, [all, range]);

  const weekly = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const r of rows) {
      const k = weekKey(r.date);
      const arr = map.get(k) ?? [];
      arr.push(r.weight);
      map.set(k, arr);
    }
    const entries = Array.from(map.entries()).map(([week, vals]) => ({
      week,
      label: week.slice(5),
      avg: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100,
    }));
    return entries.map((e, i) => ({
      ...e,
      delta: i > 0 ? Math.round((e.avg - entries[i - 1].avg) * 100) / 100 : null,
    }));
  }, [rows]);

  const onPickAndOcr = async () => {
    if (!session?.token) {
      Alert.alert('请先登录', '登录状态已失效，请重新登录');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('需要相册权限', '请在系统设置中允许 MyFoodAPP 访问照片');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 9,
      base64: true,
      quality: 0.85,
    });
    if (picked.canceled || !picked.assets.length) return;

    const images: OcrImagePayload[] = picked.assets
      .filter((a) => !!a.base64)
      .map((a) => ({
        mime_type: a.mimeType || 'image/jpeg',
        data: a.base64 as string,
      }));
    if (!images.length) {
      Alert.alert('读取失败', '未能读取选中图片的数据');
      return;
    }

    setUploading(true);
    setOcrMsg(null);
    try {
      const res = await api.ocrWeight(images, session.token, true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const preview = res.records
        .slice(-3)
        .map((r) => `${r.date}: ${r.weight !== null ? r.weight + 'kg' : ''}${r.body_fat !== null ? ` / ${r.body_fat}%` : ''}`)
        .join('；');
      setOcrMsg({
        ok: true,
        text: `AI 识别并入库成功：共 ${res.saved_count} 条${res.skipped_count ? `（跳过 ${res.skipped_count} 条）` : ''} · ${preview}`,
      });
      refresh();
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (e instanceof ApiError && e.status === 401) {
        await signOut();
        return;
      }
      setOcrMsg({ ok: false, text: e instanceof Error ? e.message : '识别失败' });
    } finally {
      setUploading(false);
    }
  };

  const onEdit = (r: WeightRecord) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const o: Record<string, unknown> = { date: r.date, time: r.time, weight: r.weight };
    if (has(r.body_fat)) o.body_fat = r.body_fat;
    if (r.note) o.note = r.note;
    router.push({ pathname: '/(tabs)/entry', params: { type: 'weight', prefill: JSON.stringify(o, null, 2) } });
  };

  const onDelete = (r: WeightRecord) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert('确认删除', `确定删除 ${r.date} ${r.time} 的体重记录吗？（不可恢复）`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          if (!session?.token) {
            Alert.alert('未登录', '请先登录账号');
            return;
          }
          try {
            await api.deleteWeight(r.date, r.time, session.token);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            refresh();
          } catch (e) {
            if (e instanceof ApiError && e.status === 401) {
              await signOut();
              return;
            }
            Alert.alert('删除失败', e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  };

  const last = all.length ? all[all.length - 1] : null;
  const prev = all.length > 1 ? all[all.length - 2] : null;
  const peak = all.length ? all.reduce((a, b) => (b.weight > a.weight ? b : a), all[0]) : null;
  const firstFatEver = all.find((r) => has(r.body_fat));
  const first = rows.length ? rows[0] : null;
  const lastMs = last ? toMs(last.date) : 0;
  const w7 = last ? all.find((r) => toMs(r.date) >= lastMs - 7 * DAY_MS) : null;
  const w30 = last ? all.find((r) => toMs(r.date) >= lastMs - 30 * DAY_MS) : null;
  const spanDays = last && first ? Math.max(1, (lastMs - toMs(first.date)) / DAY_MS) : 1;
  const rangeChange = last && first ? last.weight - first.weight : null;
  const weeklyRate = rows.length > 1 && rangeChange !== null ? (rangeChange / spanDays) * 7 : null;
  const ws = rows.map((r) => r.weight);
  const maxW = ws.length ? Math.max(...ws) : null;
  const minW = ws.length ? Math.min(...ws) : null;
  const fatKg = last && has(last.body_fat) ? (last.weight * last.body_fat) / 100 : null;
  const firstFat = rows.find((r) => has(r.body_fat));
  const rangeLabel = range ? `近${range}天` : '全部';

  const totalLost = last && peak ? peak.weight - last.weight : 0;
  const totalFatDrop = last && firstFatEver && has(last.body_fat) && has(firstFatEver.body_fat) ? firstFatEver.body_fat - last.body_fat : null;

  const labels = rows.map((r) => r.date.slice(5));
  const hasFat = rows.some((r) => has(r.body_fat));
  const compRows = rows.filter((r) => has(r.body_fat));

  const deltaColor = (v: number | null | undefined) => (!has(v) || Math.round(v * 10) === 0 ? t.sub : v < 0 ? t.green : t.red);

  const timelineSection = last ? (
    <>
      {/* 截图上传入口（放在长截图主体外，避免把操作按钮截进给朋友看的分享图里） */}
      <Pressable
        onPress={onPickAndOcr}
        disabled={uploading}
        style={({ pressed }) => [
          styles.ocrCard,
          {
            backgroundColor: t.card,
            borderColor: t.primary + '55',
            opacity: uploading ? 0.7 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <LinearGradient colors={['#6D28D9', '#2563EB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.ocrIcon}>
          {uploading ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="sparkles" size={18} color="#fff" />}
        </LinearGradient>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: t.text }}>
            {uploading ? 'Gemini AI 正在识别并入库…' : '上传体脂秤截图 · AI 自动识别入库'}
          </Text>
          <Text style={{ fontSize: 11, color: t.sub, marginTop: 2 }}>
            支持一次选 1–9 张体重或体脂截图，后台调用 Gemini 识别后自动更新图表
          </Text>
        </View>
        <Ionicons name="cloud-upload-outline" size={20} color={t.primary} />
      </Pressable>

      {ocrMsg && (
        <View style={[styles.ocrMsgBox, { backgroundColor: ocrMsg.ok ? t.goodBg : t.badBg }]}>
          <Ionicons name={ocrMsg.ok ? 'checkmark-circle' : 'alert-circle'} size={16} color={ocrMsg.ok ? t.green : t.red} />
          <Text style={{ fontSize: 12, fontWeight: '600', color: ocrMsg.ok ? t.green : t.red, flex: 1 }}>{ocrMsg.text}</Text>
        </View>
      )}

      <Card title="测量时间轴" subtitle={`共 ${rows.length} 条记录`}>
        {[...rows].reverse().map((r, i, arr) => {
          const p = i + 1 < arr.length ? arr[i + 1] : null;
          const diff = p ? r.weight - p.weight : null;
          const isLast = i === arr.length - 1;
          return (
            <View key={r.measured_at} style={styles.tlRow}>
              <View style={styles.tlRail}>
                <View style={[styles.tlDot, { backgroundColor: diff !== null && diff > 0 ? t.red : t.green }]} />
                {!isLast && <View style={[styles.tlLine, { backgroundColor: t.border }]} />}
              </View>
              <View style={[styles.tlBody, !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, color: t.sub, fontVariant: ['tabular-nums'] }}>
                    {r.date} <Text style={{ color: t.faint }}>{r.time}</Text>
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
                    <Text style={{ fontSize: 17, fontWeight: '800', color: t.text, fontVariant: ['tabular-nums'] }}>{f1(r.weight)} kg</Text>
                    {diff !== null && (
                      <View style={[styles.diffPill, { backgroundColor: diff <= 0 ? t.goodBg : t.badBg }]}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: deltaColor(diff), fontVariant: ['tabular-nums'] }}>
                          {signed(diff)}
                        </Text>
                      </View>
                    )}
                    {has(r.body_fat) && (
                      <Text style={{ fontSize: 12, color: CHART.bodyFat, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                        体脂 {f1(r.body_fat)}%
                      </Text>
                    )}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable onPress={() => onEdit(r)} style={[styles.opBtn, { borderColor: t.cardBorder, backgroundColor: t.cardElevated }]}>
                    <Ionicons name="create-outline" size={14} color={t.primary} />
                  </Pressable>
                  <Pressable onPress={() => onDelete(r)} style={[styles.opBtn, { borderColor: t.badBg, backgroundColor: t.badBg }]}>
                    <Ionicons name="trash-outline" size={14} color={t.red} />
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
      </Card>
    </>
  ) : null;

  return (
    <Screen
      title="体态追踪"
      subtitle={`累计 ${all.length} 次体脂秤记录`}
      enableShare
      shareTitle="分享我的体重与体脂变化"
      afterCapture={timelineSection}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <ErrorBanner message={error} />
      <View style={{ alignItems: 'center' }}>
        <Segmented options={RANGES} value={range} onChange={setRange} />
      </View>

      {loading && !all.length ? (
        <View style={{ paddingVertical: 80, alignItems: 'center' }}>
          <ActivityIndicator color={t.primary} />
        </View>
      ) : !last ? (
        <Card>
          <Text style={{ color: t.faint, textAlign: 'center', paddingVertical: 20 }}>暂无体重数据，点击下方按钮直接上传体脂秤截图</Text>
          <Pressable onPress={onPickAndOcr} disabled={uploading} style={[styles.ocrCard, { backgroundColor: t.cardElevated, borderColor: t.primary }]}>
            <Ionicons name="sparkles" size={18} color={t.primary} />
            <Text style={{ color: t.text, fontWeight: '700' }}>{uploading ? '识别中…' : '上传体脂秤截图自动入库'}</Text>
          </Pressable>
        </Card>
      ) : (
        <>
          <LinearGradient colors={['#5B21B6', '#3B82F6', '#0EA5E9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View>
                <Text style={styles.heroLbl}>当前体重 · {last.date}</Text>
                <Text style={styles.heroBig}>
                  {f1(last.weight)}
                  <Text style={styles.heroUnit}> kg</Text>
                </Text>
              </View>
              {totalLost > 0.2 && (
                <View style={styles.milestone}>
                  <Text style={styles.milestoneLabel}>较峰值已减</Text>
                  <Text style={styles.milestoneVal}>-{f1(totalLost)} kg</Text>
                </View>
              )}
            </View>

            <View style={styles.heroChips}>
              <View style={styles.chip}>
                <Text style={styles.chipText}>较上次 {prev ? signed(last.weight - prev.weight) : '-'} kg</Text>
              </View>
              <View style={styles.chip}>
                <Text style={styles.chipText}>
                  {rangeLabel} {signed(rangeChange)} kg
                </Text>
              </View>
              {has(last.body_fat) && (
                <View style={styles.chip}>
                  <Text style={styles.chipText}>
                    体脂 {f1(last.body_fat)}%{totalFatDrop && totalFatDrop > 0 ? ` (↓${f1(totalFatDrop)}%)` : ''}
                  </Text>
                </View>
              )}
            </View>
          </LinearGradient>

          <StatGrid>
            <StatCard
              label="近7天变化"
              value={w7 && w7 !== last ? signed(last.weight - w7.weight) : '-'}
              unit="kg"
              icon="trending-down"
              color={deltaColor(w7 && w7 !== last ? last.weight - w7.weight : null)}
              sub={w7 && w7 !== last ? `对比 ${w7.date.slice(5)} ${f1(w7.weight)} kg` : '数据不足'}
            />
            <StatCard
              label="近30天变化"
              value={w30 && w30 !== last ? signed(last.weight - w30.weight) : '-'}
              unit="kg"
              icon="calendar"
              color={deltaColor(w30 && w30 !== last ? last.weight - w30.weight : null)}
              sub={w30 && w30 !== last ? `对比 ${w30.date.slice(5)} ${f1(w30.weight)} kg` : '数据不足'}
            />
            <StatCard
              label={`${rangeLabel}平均速度`}
              value={signed(weeklyRate)}
              unit="kg/周"
              icon="speedometer"
              color={deltaColor(weeklyRate)}
              sub={`${rows.length} 次测量 · 跨 ${Math.round(spanDays)} 天`}
            />
            <StatCard
              label={`${rangeLabel}高 / 低`}
              value={`${f1(maxW)} / ${f1(minW)}`}
              unit="kg"
              icon="swap-vertical"
              color={t.primary}
              sub={`振幅 ${has(maxW) && has(minW) ? f1(maxW - minW) : '-'} kg`}
            />
            <StatCard
              label="体脂率"
              value={f1(last.body_fat)}
              unit="%"
              icon="water"
              color={CHART.bodyFat}
              progress={has(last.body_fat) ? Math.max(0.1, 1 - (last.body_fat - 12) / 20) : undefined}
              sub={firstFat && firstFat !== last && has(last.body_fat) ? `${rangeLabel} ${signed(last.body_fat - (firstFat.body_fat ?? 0))}%` : '—'}
            />
            <StatCard
              label="脂肪 / 去脂"
              value={`${f1(fatKg)} / ${has(fatKg) ? f1(last.weight - fatKg) : '-'}`}
              unit="kg"
              icon="body"
              color={CHART.lean}
              progress={has(last.body_fat) ? (100 - last.body_fat) / 100 : undefined}
              sub="按体脂率估算"
            />
          </StatGrid>

          <Card title="体重 & 体脂双轴曲线" subtitle="实线体重 · 虚线 7 日均线 · 右轴体脂率">
            <LineChart
              labels={labels}
              height={245}
              series={[
                { name: '体重', color: CHART.weight, data: ws, fill: true, dots: true, width: 2.5, unit: ' kg' },
                { name: '7日均线', color: CHART.ma, data: movingAvg(rows), dashed: true, width: 1.8, unit: ' kg' },
                ...(hasFat
                  ? [{ name: '体脂率', color: CHART.bodyFat, data: rows.map((r) => r.body_fat), axis: 'right' as const, width: 1.6, unit: '%' }]
                  : []),
              ]}
            />
          </Card>

          {compRows.length > 0 && (
            <Card title="身体成分拆解" subtitle="去脂体重与脂肪量变化（kg）">
              <BarChart
                labels={compRows.map((r) => r.date.slice(5))}
                height={215}
                series={[
                  {
                    name: '去脂体重',
                    color: CHART.lean,
                    data: compRows.map((r) => Math.round(r.weight * (100 - (r.body_fat ?? 0))) / 100),
                    stack: 'c',
                    unit: ' kg',
                  },
                  {
                    name: '脂肪',
                    color: CHART.fatMass,
                    data: compRows.map((r) => Math.round(r.weight * (r.body_fat ?? 0)) / 100),
                    stack: 'c',
                    unit: ' kg',
                  },
                ]}
              />
            </Card>
          )}

          {weekly.length > 1 && (
            <Card title="周均体重变化" subtitle="每周平均体重较前一周涨跌（绿色代表下降）">
              <BarChart
                labels={weekly.slice(1).map((x) => x.label)}
                height={195}
                series={[
                  {
                    name: '周变化',
                    color: CHART.deficitPos,
                    data: weekly.slice(1).map((x) => x.delta),
                    stack: 'w',
                    colors: weekly.slice(1).map((x) => (has(x.delta) && x.delta > 0 ? CHART.deficitNeg : CHART.deficitPos)),
                    unit: ' kg',
                  },
                ]}
              />
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: 24,
    padding: 20,
    shadowColor: '#3B82F6',
    shadowOpacity: 0.35,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
  },
  heroLbl: { color: 'rgba(255,255,255,0.82)', fontSize: 12, fontWeight: '600', marginBottom: 4 },
  heroBig: { color: '#fff', fontSize: 42, fontWeight: '800', lineHeight: 48, fontVariant: ['tabular-nums'], letterSpacing: -1 },
  heroUnit: { fontSize: 16, fontWeight: '600' },
  milestone: {
    backgroundColor: 'rgba(15, 23, 42, 0.32)',
    borderColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'flex-end',
  },
  milestoneLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 10, fontWeight: '600' },
  milestoneVal: { color: '#6EE7B7', fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'], marginTop: 2 },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  chip: { backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  chipText: { color: '#fff', fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  ocrCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  ocrIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  ocrMsgBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
  tlRow: { flexDirection: 'row', gap: 10 },
  tlRail: { width: 14, alignItems: 'center', paddingTop: 14 },
  tlDot: { width: 9, height: 9, borderRadius: 5 },
  tlLine: { width: 2, flex: 1, marginTop: 4 },
  tlBody: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  diffPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  opBtn: { width: 30, height: 30, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
