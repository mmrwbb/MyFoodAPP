import * as Haptics from 'expo-haptics';
import { useId, useState } from 'react';
import { View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { has } from '@/lib/format';
import { useTheme } from '@/lib/theme';
import { Legend, Tooltip, type LegendItem } from './Legend';
import type { RefLine } from './LineChart';
import { fmtTick, niceScale } from './scale';

export type BarSeries = {
  name: string;
  color: string;
  data: (number | null | undefined)[];
  stack: string;
  colors?: (string | undefined)[];
  unit?: string;
};

type Props = {
  labels: string[];
  series: BarSeries[];
  refLines?: RefLine[];
  height?: number;
  maxXLabels?: number;
};

export function BarChart({ labels, series, refLines = [], height = 260, maxXLabels = 7 }: Props) {
  const t = useTheme();
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);

  const n = labels.length;
  const stacks = Array.from(new Set(series.map((s) => s.stack)));
  const G = stacks.length;
  const pad = { l: 38, r: 8, t: 12, b: 22 };
  const iw = Math.max(1, w - pad.l - pad.r);
  const ih = height - pad.t - pad.b;
  const slot = n ? iw / n : iw;

  let lo = 0;
  let hi = 0;
  for (let i = 0; i < n; i++) {
    for (const st of stacks) {
      let pos = 0;
      let neg = 0;
      for (const s of series.filter((x) => x.stack === st)) {
        const v = s.data[i];
        if (!has(v)) continue;
        if (v >= 0) pos += v;
        else neg += v;
      }
      hi = Math.max(hi, pos);
      lo = Math.min(lo, neg);
    }
  }
  for (const r of refLines) {
    hi = Math.max(hi, r.value);
    lo = Math.min(lo, r.value);
  }
  const S = niceScale(lo, hi * 1.05 || 1);
  const y = (v: number) => pad.t + ih - ((v - S.min) / (S.max - S.min)) * ih;

  const groupW = (slot * 0.84) / Math.max(1, G);
  const barW = Math.max(2.5, groupW * 0.8);
  const step = Math.max(1, Math.ceil(n / maxXLabels));

  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const pick = (e: GestureResponderEvent) => {
    if (!n) return;
    const i = Math.min(n - 1, Math.max(0, Math.floor((e.nativeEvent.locationX - pad.l) / slot)));
    setSel((prev) => {
      if (prev !== i) Haptics.selectionAsync();
      return i;
    });
  };

  // 为每种出现的柱子颜色建一个纵向立体渐变
  const palette = Array.from(
    new Set(series.flatMap((s) => [s.color, ...(s.colors ?? []).filter((c): c is string => !!c)])),
  );
  const gradId = (hex: string) => `${gid}b${hex.replace(/[^a-zA-Z0-9]/g, '')}`;

  const legend: LegendItem[] = [
    ...series.map((s) => ({ label: s.name, color: s.color })),
    ...refLines.filter((r) => r.label).map((r) => ({ label: r.label as string, color: r.color, dashed: true })),
  ];

  return (
    <View>
      <View onLayout={onLayout} style={{ height }}>
        {w > 0 && (
          <Svg width={w} height={height}>
            <Defs>
              {palette.map((hex) => (
                <LinearGradient key={hex} id={gradId(hex)} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={hex} stopOpacity={1} />
                  <Stop offset="1" stopColor={hex} stopOpacity={0.58} />
                </LinearGradient>
              ))}
            </Defs>

            {S.ticks.map((v) => (
              <Line key={`g${v}`} x1={pad.l} x2={pad.l + iw} y1={y(v)} y2={y(v)} stroke={v === 0 ? t.faint : t.grid} strokeWidth={1} />
            ))}
            {S.ticks.map((v) => (
              <SvgText key={`t${v}`} x={pad.l - 6} y={y(v) + 3.5} fontSize={10} fill={t.faint} textAnchor="end">
                {fmtTick(v)}
              </SvgText>
            ))}

            {sel !== null && (
              <Rect x={pad.l + sel * slot} y={pad.t} width={slot} height={ih} rx={6} fill={t.primary} fillOpacity={t.mode === 'dark' ? 0.12 : 0.08} />
            )}

            {labels.map((_, i) =>
              stacks.map((st, g) => {
                let pos = 0;
                let neg = 0;
                const bx = pad.l + i * slot + slot * 0.08 + g * groupW + (groupW - barW) / 2;
                const dimmed = sel !== null && sel !== i;
                return series
                  .filter((s) => s.stack === st)
                  .map((s, k) => {
                    const v = s.data[i];
                    if (!has(v) || v === 0) return null;
                    const base = v >= 0 ? pos : neg;
                    const top = base + v;
                    if (v >= 0) pos = top;
                    else neg = top;
                    const y1 = y(Math.max(base, top));
                    const y2 = y(Math.min(base, top));
                    const col = s.colors?.[i] ?? s.color;
                    return (
                      <Rect
                        key={`${i}-${g}-${k}`}
                        x={bx}
                        y={y1}
                        width={barW}
                        height={Math.max(1, y2 - y1)}
                        rx={Math.min(4, barW / 2.2)}
                        fill={`url(#${gradId(col)})`}
                        fillOpacity={dimmed ? 0.45 : 1}
                      />
                    );
                  });
              }),
            )}

            {refLines.map((r, ri) => (
              <Line
                key={`r${ri}`}
                x1={pad.l}
                x2={pad.l + iw}
                y1={y(r.value)}
                y2={y(r.value)}
                stroke={r.color}
                strokeOpacity={0.65}
                strokeWidth={1.2}
                strokeDasharray="5,4"
              />
            ))}

            {labels.map((lb, i) =>
              i % step === 0 ? (
                <SvgText key={`x${i}`} x={pad.l + i * slot + slot / 2} y={height - 5} fontSize={10} fill={t.faint} textAnchor="middle">
                  {lb}
                </SvgText>
              ) : null,
            )}
          </Svg>
        )}
        <View
          style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
          onStartShouldSetResponder={() => true}
          onResponderGrant={pick}
          onResponderMove={pick}
          onResponderTerminationRequest={() => true}
        />
        {sel !== null && w > 0 && (
          <Tooltip
            title={labels[sel]}
            rows={series
              .filter((s) => has(s.data[sel]))
              .map((s) => ({ label: s.name, color: s.colors?.[sel] ?? s.color, value: `${fmtTick(s.data[sel] as number)}${s.unit ?? ''}` }))}
            {...(pad.l + sel * slot > w / 2 ? { left: pad.l + 6 } : { right: pad.r + 6 })}
          />
        )}
      </View>
      <Legend items={legend} />
    </View>
  );
}
