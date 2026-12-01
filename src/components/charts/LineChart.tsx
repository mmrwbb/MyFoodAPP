import * as Haptics from 'expo-haptics';
import { useId, useState } from 'react';
import { View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import { has } from '@/lib/format';
import { useTheme } from '@/lib/theme';
import { Legend, Tooltip, type LegendItem } from './Legend';
import { areaPath, fmtTick, linePath, niceScale, segments, type Pt } from './scale';

export type LineSeries = {
  name: string;
  color: string;
  data: (number | null | undefined)[];
  axis?: 'left' | 'right';
  dashed?: boolean;
  fill?: boolean;
  dots?: boolean;
  width?: number;
  unit?: string;
  hideInTooltip?: boolean;
};

export type RefLine = { value: number; color: string; label?: string; axis?: 'left' | 'right' };

type Props = {
  labels: string[];
  series: LineSeries[];
  refLines?: RefLine[];
  height?: number;
  maxXLabels?: number;
  tooltipExtra?: (index: number) => string | undefined;
};

export function LineChart({ labels, series, refLines = [], height = 240, maxXLabels = 6, tooltipExtra }: Props) {
  const t = useTheme();
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);

  const n = labels.length;
  const hasRight = series.some((s) => s.axis === 'right');
  const pad = { l: 36, r: hasRight ? 34 : 10, t: 12, b: 22 };
  const iw = Math.max(1, w - pad.l - pad.r);
  const ih = height - pad.t - pad.b;
  const bottom = pad.t + ih;
  const x = (i: number) => pad.l + (n <= 1 ? iw / 2 : (i * iw) / (n - 1));

  const valsFor = (ax: 'left' | 'right') => [
    ...series.filter((s) => (s.axis ?? 'left') === ax).flatMap((s) => s.data.filter(has)),
    ...refLines.filter((r) => (r.axis ?? 'left') === ax).map((r) => r.value),
  ];
  const mkScale = (vals: number[]) => {
    const mn = Math.min(...vals);
    const mx = Math.max(...vals);
    const g = (mx - mn) * 0.08 || 1;
    return niceScale(mn - g, mx + g);
  };
  const L = mkScale(valsFor('left'));
  const R = hasRight ? mkScale(valsFor('right')) : null;
  const y = (v: number, ax: 'left' | 'right' = 'left') => {
    const s = ax === 'right' && R ? R : L;
    return pad.t + ih - ((v - s.min) / (s.max - s.min)) * ih;
  };

  const step = Math.max(1, Math.ceil(n / maxXLabels));
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const pick = (e: GestureResponderEvent) => {
    if (n === 0) return;
    const lx = e.nativeEvent.locationX;
    const i = Math.min(n - 1, Math.max(0, n <= 1 ? 0 : Math.round(((lx - pad.l) / iw) * (n - 1))));
    setSel((prev) => {
      if (prev !== i) Haptics.selectionAsync();
      return i;
    });
  };

  const legend: LegendItem[] = [
    ...series.map((s) => ({ label: s.name, color: s.color, dashed: s.dashed })),
    ...refLines.filter((r) => r.label).map((r) => ({ label: r.label as string, color: r.color, dashed: true })),
  ];

  return (
    <View>
      <View onLayout={onLayout} style={{ height }}>
        {w > 0 && (
          <Svg width={w} height={height}>
            <Defs>
              {series.map((s, si) =>
                s.fill ? (
                  <LinearGradient key={si} id={`${gid}g${si}`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={s.color} stopOpacity={t.mode === 'dark' ? 0.42 : 0.30} />
                    <Stop offset="0.7" stopColor={s.color} stopOpacity={0.08} />
                    <Stop offset="1" stopColor={s.color} stopOpacity={0.0} />
                  </LinearGradient>
                ) : null,
              )}
            </Defs>

            {L.ticks.map((v) => (
              <Line key={`gl${v}`} x1={pad.l} x2={pad.l + iw} y1={y(v)} y2={y(v)} stroke={t.grid} strokeWidth={1} />
            ))}
            {L.ticks.map((v) => (
              <SvgText key={`tl${v}`} x={pad.l - 6} y={y(v) + 3.5} fontSize={10} fill={t.faint} textAnchor="end">
                {fmtTick(v)}
              </SvgText>
            ))}
            {R?.ticks.map((v) => (
              <SvgText key={`tr${v}`} x={pad.l + iw + 6} y={y(v, 'right') + 3.5} fontSize={10} fill={t.faint} textAnchor="start">
                {fmtTick(v)}
              </SvgText>
            ))}

            {labels.map((lb, i) =>
              i % step === 0 ? (
                <SvgText key={`x${i}`} x={x(i)} y={height - 5} fontSize={10} fill={t.faint} textAnchor="middle">
                  {lb}
                </SvgText>
              ) : null,
            )}

            {refLines.map((r, ri) => (
              <Line
                key={`ref${ri}`}
                x1={pad.l}
                x2={pad.l + iw}
                y1={y(r.value, r.axis)}
                y2={y(r.value, r.axis)}
                stroke={r.color}
                strokeOpacity={0.65}
                strokeWidth={1.2}
                strokeDasharray="5,4"
              />
            ))}

            {series.map((s, si) => {
              const ax = s.axis ?? 'left';
              const pts: (Pt | null)[] = s.data.map((v, i) => (has(v) ? { x: x(i), y: y(v, ax) } : null));
              const segs = segments(pts);
              const strokeW = s.width ?? 2.4;
              return (
                <G key={`s${si}`}>
                  {s.fill && segs.map((seg, k) => <Path key={`a${k}`} d={areaPath(seg, bottom)} fill={`url(#${gid}g${si})`} />)}
                  {/* 暗黑模式柔和霓虹发光层 */}
                  {t.mode === 'dark' &&
                    !s.dashed &&
                    segs.map((seg, k) => (
                      <Path
                        key={`glow${k}`}
                        d={linePath(seg)}
                        stroke={s.color}
                        strokeOpacity={0.24}
                        strokeWidth={strokeW + 5}
                        fill="none"
                        strokeLinecap="round"
                      />
                    ))}
                  {segs.map((seg, k) => (
                    <Path
                      key={`l${k}`}
                      d={linePath(seg)}
                      stroke={s.color}
                      strokeWidth={strokeW}
                      fill="none"
                      strokeDasharray={s.dashed ? '6,4' : undefined}
                      strokeLinecap="round"
                    />
                  ))}
                  {s.dots &&
                    n <= 32 &&
                    pts.map((p, i) => (p ? <Circle key={`d${i}`} cx={p.x} cy={p.y} r={3} fill={t.card} stroke={s.color} strokeWidth={2} /> : null))}
                </G>
              );
            })}

            {sel !== null && (
              <>
                <Line x1={x(sel)} x2={x(sel)} y1={pad.t} y2={bottom} stroke={t.primary} strokeOpacity={0.5} strokeWidth={1.2} strokeDasharray="3,3" />
                {series.map((s, si) => {
                  const v = s.data[sel];
                  if (!has(v)) return null;
                  const cy = y(v, s.axis ?? 'left');
                  return (
                    <G key={`sel${si}`}>
                      <Circle cx={x(sel)} cy={cy} r={8} fill={s.color} fillOpacity={0.22} />
                      <Circle cx={x(sel)} cy={cy} r={4.5} fill={s.color} stroke={t.card} strokeWidth={2} />
                    </G>
                  );
                })}
              </>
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
            title={labels[sel] + (tooltipExtra?.(sel) ? `  ${tooltipExtra(sel)}` : '')}
            rows={series
              .filter((s) => !s.hideInTooltip && has(s.data[sel]))
              .map((s) => ({ label: s.name, color: s.color, value: `${fmtTick(s.data[sel] as number)}${s.unit ?? ''}` }))}
            {...(x(sel) > w / 2 ? { left: 8 + pad.l } : { right: 8 + pad.r })}
          />
        )}
      </View>
      <Legend items={legend} />
    </View>
  );
}
