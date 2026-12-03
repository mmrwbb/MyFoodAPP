import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme';

function TabIcon({
  name,
  focused,
  color,
}: {
  name: keyof typeof Ionicons.glyphMap;
  focused: boolean;
  color: string;
}) {
  const t = useTheme();
  return (
    <View style={[styles.pill, focused && { backgroundColor: t.tabActiveBg }]}>
      <Ionicons name={name} size={21} color={color} />
    </View>
  );
}

export default function TabLayout() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 12);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: t.bg, paddingTop: insets.top },
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.faint,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginTop: 2 },
        tabBarStyle: {
          position: 'absolute',
          left: 16,
          right: 16,
          bottom,
          height: 66,
          paddingTop: 6,
          paddingBottom: 8,
          borderRadius: 24,
          backgroundColor: t.tabBarBg,
          borderTopWidth: 0,
          borderWidth: 1,
          borderColor: t.tabBarBorder,
          shadowColor: '#000',
          shadowOpacity: t.mode === 'dark' ? 0.5 : 0.14,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 12,
        },
      }}
      screenListeners={{
        tabPress: () => {
          if (Platform.OS !== 'web') Haptics.selectionAsync();
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: '看板',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'flame' : 'flame-outline'} focused={focused} color={color ? String(color) : t.faint} />
          ),
        }}
      />
      <Tabs.Screen
        name="details"
        options={{
          title: '明细',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'restaurant' : 'restaurant-outline'} focused={focused} color={color ? String(color) : t.faint} />
          ),
        }}
      />
      <Tabs.Screen
        name="health"
        options={{
          title: '健康',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'heart' : 'heart-outline'} focused={focused} color={color ? String(color) : t.faint} />
          ),
        }}
      />
      <Tabs.Screen
        name="weight"
        options={{
          title: '体重',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'pulse' : 'pulse-outline'} focused={focused} color={color ? String(color) : t.faint} />
          ),
        }}
      />
      <Tabs.Screen
        name="entry"
        options={{
          title: '录入',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'add-circle' : 'add-circle-outline'} focused={focused} color={color ? String(color) : t.faint} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  pill: {
    width: 46,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
