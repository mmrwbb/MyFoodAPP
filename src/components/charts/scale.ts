export type Pt = { x: number; y: number };

export function niceScale(min: number, max: number, ticks = 4) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0;
    max = 1;
  }
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const rough = (max - min) / ticks;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const norm = rough / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const vals: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) vals.push(Math.round(v * 1e6) / 1e6);
  return { min: lo, max: hi, ticks: vals };
}

export function fmtTick(v: number): string {
  if (Math.abs(v) >= 1000) return (v / 1000).toFixed(v % 1000 === 0 ? 0 : 1) + 'k';
  return String(Math.round(v * 10) / 10);
}

/** 按 null 断开成多段 */
export function segments(pts: (Pt | null)[]): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  for (const p of pts) {
    if (p) cur.push(p);
    else if (cur.length) {
      out.push(cur);
      cur = [];
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

/** 平滑曲线（Catmull-Rom → 贝塞尔） */
export function linePath(seg: Pt[], smooth = true): string {
  if (!seg.length) return '';
  let d = `M${seg[0].x},${seg[0].y}`;
  for (let i = 1; i < seg.length; i++) {
    const p1 = seg[i - 1];
    const p2 = seg[i];
    if (!smooth) {
      d += ` L${p2.x},${p2.y}`;
      continue;
    }
    const p0 = seg[i - 2] ?? p1;
    const p3 = seg[i + 1] ?? p2;
    const k = 0.18;
    const c1x = p1.x + (p2.x - p0.x) * k;
    const c1y = p1.y + (p2.y - p0.y) * k;
    const c2x = p2.x - (p3.x - p1.x) * k;
    const c2y = p2.y - (p3.y - p1.y) * k;
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2.x},${p2.y}`;
  }
  return d;
}

export function areaPath(seg: Pt[], bottom: number, smooth = true): string {
  if (!seg.length) return '';
  return `${linePath(seg, smooth)} L${seg[seg.length - 1].x},${bottom} L${seg[0].x},${bottom} Z`;
}
