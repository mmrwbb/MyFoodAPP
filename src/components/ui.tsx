import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import ViewShot, { type ViewShotRef } from 'react-native-view-shot';

import { useTheme, useThemeControl } from '@/lib/theme';

export function Screen({
  title,
  subtitle,
  right,
  enableShare,
  shareTitle,
  children,
  afterCapture,
  refreshing,
  onRefresh,
}: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  enableShare?: boolean;
  shareTitle?: string;
  children: ReactNode;
  /** 放在长截图之外的底部长列表（避免分享到微信时图片过长被压缩糊掉） */
  afterCapture?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const t = useTheme();
  const shotRef = useRef<ViewShotRef>(null);
  const [capturing, setCapturing] = useState(false);

  const onShare = async () => {
    if (!shotRef.current?.capture || capturing) return;
    setCapturing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      // 等一帧让状态刷新后再截完整长图
      await new Promise((r) => setTimeout(r, 80));
      const uri = await shotRef.current.capture();
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert('无法分享', '当前设备不支持系统分享面板');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: shareTitle ?? title ?? '分享截图',
      });
    } catch (e) {
      Alert.alert('截图失败', e instanceof Error ? e.message : String(e));
    } finally {
      setCapturing(false);
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{ paddingBottom: 112 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.primary} colors={[t.primary]} />
        ) : undefined
      }
    >
      <ViewShot ref={shotRef} options={{ format: 'png', quality: 1, result: 'tmpfile' }} style={{ backgroundColor: t.bg, padding: 14, gap: 14 }}>
        {title && (
          <View style={styles.screenHeader}>
            <View style={{ flex: 1 }}>
              {subtitle && <Text style={[styles.screenSub, { color: t.sub }]}>{subtitle}</Text>}
              <Text style={[styles.screenTitle, { color: t.text }]}>{title}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {enableShare && (
                <Pressable
                  onPress={onShare}
                  disabled={capturing}
                  style={({ pressed }) => [
                    styles.sharePill,
                    {
                      backgroundColor: t.card,
                      borderColor: t.cardBorder,
                      opacity: capturing ? 0.6 : pressed ? 0.72 : 1,
                    },
                  ]}
                >
                  {capturing ? (
                    <ActivityIndicator size="small" color={t.primary} />
                  ) : (
                    <>
                      <Ionicons name="share-outline" size={16} color={t.primary} />
                      <Text style={{ fontSize: 12, fontWeight: '700', color: t.text }}>截图分享</Text>
                    </>
                  )}
                </Pressable>
              )}
              {right ?? <ThemeToggle />}
            </View>
          </View>
        )}
        {children}
        {enableShare && (
          <View style={styles.watermark}>
            <Text style={{ fontSize: 11, color: t.faint, fontWeight: '600' }}>MyFoodAPP · kofo.top · {todayStr}</Text>
          </View>
        )}
      </ViewShot>

      {afterCapture && <View style={{ paddingHorizontal: 14, gap: 14 }}>{afterCapture}</View>}
    </ScrollView>
  );
}

export function ThemeToggle() {
  const { theme, toggleTheme } = useThemeControl();
  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        toggleTheme();
      }}
      style={({ pressed }) => [
        styles.iconPill,
        {
          backgroundColor: theme.card,
          borderColor: theme.cardBorder,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Ionicons name={theme.mode === 'dark' ? 'sunny' : 'moon'} size={17} color={theme.mode === 'dark' ? '#FBBF24' : '#6366F1'} />
    </Pressable>
  );
}

export function Card({
  title,
  subtitle,
  right,
  children,
  style,
}: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  style?: ViewStyle;
}) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: t.card,
          borderColor: t.cardBorder,
          shadowOpacity: t.mode === 'dark' ? 0.35 : 0.06,
        },
        style,
      ]}
    >
      {(title || right) && (
        <View style={styles.cardHead}>
          <View style={{ flex: 1 }}>
            {title ? <Text style={[styles.cardTitle, { color: t.text }]}>{title}</Text> : null}
            {subtitle ? <Text style={[styles.cardSub, { color: t.faint }]}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

export function StatCard({
  label,
  value,
  unit,
  sub,
  color,
  icon,
  progress,
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: ReactNode;
  color?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  progress?: number;
}) {
  const t = useTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const accent = color ?? t.primary;

  const onPressIn = () => {
    Animated.spring(scale, { toValue: 0.96, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  };
  const onPressOut = () => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 8 }).start();
  };

  return (
    <Animated.View style={[styles.statWrap, { transform: [{ scale }] }]}>
      <Pressable
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => Haptics.selectionAsync()}
        style={[
          styles.stat,
          {
            backgroundColor: t.card,
            borderColor: t.cardBorder,
            shadowOpacity: t.mode === 'dark' ? 0.3 : 0.05,
          },
        ]}
      >
        <View style={styles.statTop}>
          <Text style={[styles.statLabel, { color: t.sub }]} numberOfLines={1}>
            {label}
          </Text>
          {icon && (
            <View style={[styles.statIcon, { backgroundColor: accent + '20' }]}>
              <Ionicons name={icon} size={13} color={accent} />
            </View>
          )}
        </View>

        <Text style={[styles.statVal, { color: color ?? t.text }]} numberOfLines={1} adjustsFontSizeToFit>
          {value}
          {unit ? <Text style={[styles.statUnit, { color: t.sub }]}> {unit}</Text> : null}
        </Text>

        {progress !== undefined && (
          <View style={[styles.miniTrack, { backgroundColor: t.chip }]}>
            <View style={[styles.miniFill, { width: `${Math.max(4, Math.min(100, progress * 100))}%`, backgroundColor: accent }]} />
          </View>
        )}

        {sub ? (
          typeof sub === 'string' ? (
            <Text style={[styles.statSub, { color: t.faint }]} numberOfLines={1}>
              {sub}
            </Text>
          ) : (
            sub
          )
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const t = useTheme();
  return (
    <View style={[styles.seg, { backgroundColor: t.card, borderColor: t.cardBorder }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => {
              if (!active) {
                Haptics.selectionAsync();
                onChange(o.value);
              }
            }}
            style={[styles.segItem, active && { backgroundColor: t.primary }]}
          >
            <Text style={{ fontSize: 13, color: active ? '#fff' : t.sub, fontWeight: active ? '700' : '500' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Badge({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'good' | 'bad' }) {
  const t = useTheme();
  const bg = tone === 'good' ? t.goodBg : tone === 'bad' ? t.badBg : t.chip;
  const fg = tone === 'good' ? t.green : tone === 'bad' ? t.red : t.sub;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={{ fontSize: 11, color: fg, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{text}</Text>
    </View>
  );
}

export function Button({
  title,
  onPress,
  color,
  variant = 'solid',
  disabled,
  icon,
}: {
  title: string;
  onPress: () => void;
  color?: string;
  variant?: 'solid' | 'outline';
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const t = useTheme();
  if (variant === 'solid') {
    const c1 = color ?? '#38BDF8';
    const c2 = color ?? '#6366F1';
    return (
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onPress();
        }}
        disabled={disabled}
        style={({ pressed }) => [{ opacity: disabled ? 0.5 : pressed ? 0.8 : 1, borderRadius: 12, overflow: 'hidden' }]}
      >
        <LinearGradient colors={[c1, c2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.btn}>
          {icon && <Ionicons name={icon} size={15} color="#fff" />}
          <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>{title}</Text>
        </LinearGradient>
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        {
          borderWidth: 1,
          borderColor: t.cardBorder,
          backgroundColor: t.cardElevated,
          opacity: disabled ? 0.5 : pressed ? 0.72 : 1,
        },
      ]}
    >
      {icon && <Ionicons name={icon} size={15} color={t.text} />}
      <Text style={{ color: t.text, fontSize: 13, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  const t = useTheme();
  if (!message) return null;
  return (
    <View style={[styles.banner, { backgroundColor: t.badBg, borderColor: t.red + '40' }]}>
      <Ionicons name="alert-circle" size={16} color={t.red} />
      <Text style={{ color: t.red, fontSize: 13, flex: 1 }}>加载失败：{message}（下拉重试）</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingHorizontal: 2,
    marginBottom: 2,
  },
  screenSub: { fontSize: 12, fontWeight: '600', letterSpacing: 0.4, marginBottom: 2 },
  screenTitle: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  sharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 19,
    borderWidth: 1,
  },
  iconPill: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watermark: { alignItems: 'center', paddingTop: 4, paddingBottom: 2 },
  card: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  cardSub: { fontSize: 11, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statWrap: { flexBasis: '47%', flexGrow: 1 },
  stat: {
    borderRadius: 18,
    padding: 13,
    borderWidth: 1,
    shadowColor: '#000',
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  statTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6 },
  statLabel: { fontSize: 12, fontWeight: '600', flex: 1 },
  statIcon: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  statVal: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.4 },
  statUnit: { fontSize: 12, fontWeight: '600' },
  miniTrack: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 8 },
  miniFill: { height: 4, borderRadius: 2 },
  statSub: { fontSize: 11, marginTop: 6 },
  seg: { flexDirection: 'row', borderRadius: 14, padding: 4, borderWidth: 1, gap: 2 },
  segItem: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  btn: { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, borderWidth: 1 },
});
