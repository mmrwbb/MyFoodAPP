import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, Card, ErrorBanner, Screen } from '@/components/ui';
import { api, ApiError, MEALS, type DetailDay, type MealKey } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmt, has, weekday } from '@/lib/format';
import { CHART, useTheme } from '@/lib/theme';
import { useCachedQuery } from '@/lib/useCachedQuery';

const MEAL_META: Record<MealKey, { icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  breakfast: { icon: 'sunny', color: '#FBBF24' },
  lunch: { icon: 'restaurant', color: '#38BDF8' },
  dinner: { icon: 'moon', color: '#A78BFA' },
  snack: { icon: 'flash', color: '#34D399' },
};

export default function DetailsScreen() {
  const t = useTheme();
  const { session, signOut } = useAuth();
  const { data, loading, refreshing, error, refresh } = useCachedQuery('details14', () => api.details(14));
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const days = data?.days ?? [];

  const isOpen = (d: string, idx: number) => (d in collapsed ? !collapsed[d] : idx < 2);
  const toggle = (d: string, idx: number) => {
    Haptics.selectionAsync();
    setCollapsed((p) => ({ ...p, [d]: isOpen(d, idx) }));
  };

  const onEdit = (day: DetailDay) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: '/(tabs)/entry', params: { type: 'record', editDate: day.date } });
  };

  const onDelete = (day: DetailDay) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert('确认删除', `确定要删除 ${day.date} 的饮食记录吗？（不可恢复）`, [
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
            await api.deleteRecord(day.date, session.token);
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

  return (
    <Screen title="饮食日志" subtitle={`近 ${days.length} 天每餐明细 · 点击卡片展开`} refreshing={refreshing} onRefresh={refresh}>
      <ErrorBanner message={error} />
      {loading && !days.length ? (
        <View style={{ paddingVertical: 80, alignItems: 'center' }}>
          <ActivityIndicator color={t.primary} />
        </View>
      ) : !days.length ? (
        <Card>
          <Text style={{ color: t.faint, textAlign: 'center', paddingVertical: 28 }}>暂无饮食记录</Text>
        </Card>
      ) : (
        days.map((day, idx) => {
          const open = isOpen(day.date, idx);
          const proCal = day.total_protein * 4;
          const carbCal = day.total_carbs * 4;
          const totalRef = Math.max(day.total_calories, proCal + carbCal, 1);
          const proPct = Math.min(100, (proCal / totalRef) * 100);
          const carbPct = Math.min(100 - proPct, (carbCal / totalRef) * 100);
          const otherPct = Math.max(0, 100 - proPct - carbPct);

          return (
            <Card key={day.date}>
              <Pressable onPress={() => toggle(day.date, idx)} style={styles.dayHead}>
                <View style={styles.row}>
                  <View style={[styles.dayDot, { backgroundColor: has(day.calorie_deficit) && day.calorie_deficit < 0 ? t.red : t.green }]} />
                  <Text style={[styles.dateText, { color: t.text }]}>{day.date}</Text>
                  <Text style={{ fontSize: 12, color: t.sub, fontWeight: '600' }}>{weekday(day.date)}</Text>
                  <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={15} color={t.faint} />
                </View>
                <View style={styles.row}>
                  <Pressable onPress={() => onEdit(day)} style={[styles.opBtn, { borderColor: t.cardBorder, backgroundColor: t.cardElevated }]}>
                    <Ionicons name="create-outline" size={14} color={t.primary} />
                  </Pressable>
                  <Pressable onPress={() => onDelete(day)} style={[styles.opBtn, { borderColor: t.badBg, backgroundColor: t.badBg }]}>
                    <Ionicons name="trash-outline" size={14} color={t.red} />
                  </Pressable>
                </View>
              </Pressable>

              {/* 当天营养结构彩条 */}
              <View style={[styles.macroBar, { backgroundColor: t.chip }]}>
                <View style={{ width: `${proPct}%`, backgroundColor: CHART.protein }} />
                <View style={{ width: `${carbPct}%`, backgroundColor: CHART.carbs }} />
                <View style={{ width: `${otherPct}%`, backgroundColor: CHART.intake }} />
              </View>

              <View style={styles.badges}>
                <Badge text={`摄入 ${fmt(day.total_calories)} kcal`} />
                <Badge text={`蛋白 ${fmt(day.total_protein)}g`} />
                <Badge text={`碳水 ${fmt(day.total_carbs)}g`} />
                {has(day.active_energy) && <Badge text={`活动 ${fmt(day.active_energy)}`} />}
                {has(day.calorie_deficit) && (
                  <Badge
                    text={`${day.calorie_deficit >= 0 ? '缺口' : '盈余'} ${fmt(Math.abs(day.calorie_deficit))} kcal`}
                    tone={day.calorie_deficit >= 0 ? 'good' : 'bad'}
                  />
                )}
              </View>

              {open && (
                <>
                  {!!day.note && (
                    <View style={[styles.noteBox, { backgroundColor: t.input, borderColor: t.border }]}>
                      <Text style={{ fontSize: 12, color: t.sub, lineHeight: 18 }}>{day.note}</Text>
                    </View>
                  )}

                  {MEALS.map((m) => {
                    const items = day.meals[m.key] ?? [];
                    if (!items.length) return null;
                    const meta = MEAL_META[m.key];
                    const subCal = fmt(items.reduce((a, b) => a + b.calories, 0));
                    const subPro = fmt(items.reduce((a, b) => a + b.protein, 0));
                    const subCarb = fmt(items.reduce((a, b) => a + b.carbs, 0));
                    return (
                      <View key={m.key} style={styles.mealBlock}>
                        <View style={styles.mealHead}>
                          <View style={styles.row}>
                            <View style={[styles.mealIcon, { backgroundColor: meta.color + '22' }]}>
                              <Ionicons name={meta.icon} size={13} color={meta.color} />
                            </View>
                            <Text style={{ fontSize: 13, fontWeight: '700', color: t.text }}>{m.label}</Text>
                          </View>
                          <Text style={{ fontSize: 11, color: t.sub, fontVariant: ['tabular-nums'] }}>
                            {subCal} kcal · P {subPro}g · C {subCarb}g
                          </Text>
                        </View>
                        {items.map((it, i) => (
                          <View key={i} style={[styles.itemRow, { borderBottomColor: t.border }]}>
                            <View style={{ flex: 1, paddingRight: 8 }}>
                              <Text style={{ fontSize: 13, color: t.text, fontWeight: '500' }}>
                                {it.name}
                                {it.amount ? <Text style={{ fontSize: 11, color: t.faint }}> · {it.amount}</Text> : null}
                              </Text>
                            </View>
                            <Text style={[styles.numCol, { color: t.text, fontWeight: '700' }]}>{fmt(it.calories)}</Text>
                            <Text style={[styles.numCol, { color: CHART.protein }]}>{fmt(it.protein)}g</Text>
                            <Text style={[styles.numCol, { color: CHART.carbs }]}>{fmt(it.carbs)}g</Text>
                          </View>
                        ))}
                      </View>
                    );
                  })}
                </>
              )}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  dayHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dayDot: { width: 8, height: 8, borderRadius: 4 },
  dateText: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  opBtn: { width: 30, height: 30, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  macroBar: { flexDirection: 'row', height: 5, borderRadius: 3, overflow: 'hidden', marginBottom: 10 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  noteBox: { padding: 10, borderRadius: 12, marginTop: 12, borderWidth: 1 },
  mealBlock: { marginTop: 14 },
  mealHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  mealIcon: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  itemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth },
  numCol: { width: 46, textAlign: 'right', fontSize: 12, fontVariant: ['tabular-nums'] },
});
