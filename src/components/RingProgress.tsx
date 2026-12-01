import { useEffect, useId, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Stop } from 'react-native-svg';

import { useTheme } from '@/lib/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type RingSpec = {
  progress: number; // 0..1+
  colorStart: string;
  colorEnd: string;
};

/** Apple Fitness 风格同心发光渐变圆环 */
export function ActivityRings({ rings, size = 128, strokeWidth = 11, gap = 5 }: { rings: RingSpec[]; size?: number; strokeWidth?: number; gap?: number }) {
  const t = useTheme();
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [anim, rings.map((r) => r.progress.toFixed(2)).join(',')]);

  const cx = size / 2;
  const cy = size / 2;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Defs>
          {rings.map((r, i) => (
            <LinearGradient key={i} id={`${gid}r${i}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={r.colorStart} />
              <Stop offset="1" stopColor={r.colorEnd} />
            </LinearGradient>
          ))}
        </Defs>
        {rings.map((r, i) => {
          const radius = size / 2 - strokeWidth / 2 - i * (strokeWidth + gap);
          const circum = 2 * Math.PI * radius;
          const clamped = Math.max(0.03, Math.min(1, r.progress));
          const dashOffset = anim.interpolate({
            inputRange: [0, 1],
            outputRange: [circum, circum * (1 - clamped)],
          });
          return (
            <G key={i}>
              {/* 轨道底环 */}
              <Circle
                cx={cx}
                cy={cy}
                r={radius}
                stroke={t.mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}
                strokeWidth={strokeWidth}
                fill="none"
              />
              {/* 柔和外发光 */}
              {t.mode === 'dark' && (
                <AnimatedCircle
                  cx={cx}
                  cy={cy}
                  r={radius}
                  stroke={r.colorStart}
                  strokeOpacity={0.22}
                  strokeWidth={strokeWidth + 4}
                  strokeDasharray={`${circum} ${circum}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                  fill="none"
                  rotation={-90}
                  origin={`${cx}, ${cy}`}
                />
              )}
              {/* 主进度环 */}
              <AnimatedCircle
                cx={cx}
                cy={cy}
                r={radius}
                stroke={`url(#${gid}r${i})`}
                strokeWidth={strokeWidth}
                strokeDasharray={`${circum} ${circum}`}
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
                fill="none"
                rotation={-90}
                origin={`${cx}, ${cy}`}
              />
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
