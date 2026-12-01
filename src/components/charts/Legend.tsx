import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/lib/theme';

export type LegendItem = { label: string; color: string; dashed?: boolean };

export function Legend({ items }: { items: LegendItem[] }) {
  const t = useTheme();
  return (
    <View style={styles.wrap}>
      {items.map((it) => (
        <View key={it.label} style={[styles.item, { backgroundColor: t.chip }]}>
          <View
            style={[
              styles.swatch,
              it.dashed
                ? { borderTopWidth: 2, borderStyle: 'dashed', borderColor: it.color, height: 0, width: 12, borderRadius: 0 }
                : { backgroundColor: it.color },
            ]}
          />
          <Text style={{ fontSize: 11, color: t.sub, fontWeight: '500' }}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

export type TooltipRow = { label: string; color: string; value: string };

export function Tooltip({ title, rows, left, right }: { title: string; rows: TooltipRow[]; left?: number; right?: number }) {
  return (
    <View pointerEvents="none" style={[styles.tip, left !== undefined ? { left } : { right }]}>
      <Text style={styles.tipTitle}>{title}</Text>
      {rows.map((r) => (
        <View key={r.label} style={styles.tipRow}>
          <View style={[styles.dot, { backgroundColor: r.color }]} />
          <Text style={styles.tipLabel}>{r.label}</Text>
          <Text style={styles.tipVal}>{r.value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  swatch: { width: 8, height: 8, borderRadius: 4 },
  tip: {
    position: 'absolute',
    top: 4,
    backgroundColor: 'rgba(9, 13, 24, 0.92)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: 128,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  tipTitle: { color: '#F8FAFC', fontSize: 12, fontWeight: '700', marginBottom: 4, fontVariant: ['tabular-nums'] },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  tipLabel: { color: '#94A3B8', fontSize: 11, flex: 1 },
  tipVal: { color: '#F8FAFC', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
