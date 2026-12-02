import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, ThemeToggle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/lib/theme';

export default function LoginScreen() {
  const t = useTheme();
  const { signIn } = useAuth();
  const [username, setUsername] = useState('mmrwbb');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onSubmit = async () => {
    if (!username.trim() || !password) {
      setErr('请输入用户名和密码');
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      await signIn(username.trim(), password);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErr(e instanceof Error ? e.message : '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, { backgroundColor: t.bg }]}
    >
      <View style={styles.topBar}>
        <ThemeToggle />
      </View>

      <View style={styles.center}>
        <LinearGradient colors={['#6D28D9', '#2563EB', '#0EA5E9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.logo}>
          <Ionicons name="flame" size={34} color="#fff" />
        </LinearGradient>

        <Text style={[styles.title, { color: t.text }]}>MyFoodAPP</Text>
        <Text style={[styles.sub, { color: t.sub }]}>个人饮食 · 热量缺口 · 体态追踪</Text>

        <View style={[styles.card, { backgroundColor: t.card, borderColor: t.cardBorder }]}>
          <Text style={[styles.fieldLabel, { color: t.sub }]}>用户名</Text>
          <View style={[styles.inputRow, { backgroundColor: t.input, borderColor: t.cardBorder }]}>
            <Ionicons name="person-outline" size={17} color={t.faint} />
            <TextInput
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="输入用户名"
              placeholderTextColor={t.faint}
              style={[styles.input, { color: t.text }]}
            />
          </View>

          <Text style={[styles.fieldLabel, { color: t.sub, marginTop: 14 }]}>密码</Text>
          <View style={[styles.inputRow, { backgroundColor: t.input, borderColor: t.cardBorder }]}>
            <Ionicons name="lock-closed-outline" size={17} color={t.faint} />
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPw}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={onSubmit}
              placeholder="输入登录密码"
              placeholderTextColor={t.faint}
              style={[styles.input, { color: t.text }]}
            />
            <Pressable onPress={() => setShowPw((v) => !v)} hitSlop={8}>
              <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={18} color={t.faint} />
            </Pressable>
          </View>

          {err && (
            <View style={[styles.errBox, { backgroundColor: t.badBg }]}>
              <Ionicons name="alert-circle" size={15} color={t.red} />
              <Text style={{ color: t.red, fontSize: 12, fontWeight: '600', flex: 1 }}>{err}</Text>
            </View>
          )}

          <View style={{ marginTop: 18 }}>
            <Button title={loading ? '登录中…' : '登录并记住 30 天'} icon="log-in-outline" onPress={onSubmit} disabled={loading} />
          </View>

          <View style={styles.hintRow}>
            <Ionicons name="shield-checkmark-outline" size={13} color={t.green} />
            <Text style={{ color: t.faint, fontSize: 11 }}>身份凭证加密保存于 iOS 钥匙串，30 天内自动免登</Text>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 20 },
  topBar: { alignItems: 'flex-end', paddingTop: 58 },
  center: { flex: 1, justifyContent: 'center', marginTop: -40 },
  logo: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 14,
    shadowColor: '#3B82F6',
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  title: { fontSize: 28, fontWeight: '800', textAlign: 'center', letterSpacing: -0.5 },
  sub: { fontSize: 13, textAlign: 'center', marginTop: 4, marginBottom: 24 },
  card: {
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  fieldLabel: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 48,
  },
  input: { flex: 1, fontSize: 15 },
  errBox: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, borderRadius: 10, marginTop: 12 },
  hintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 14 },
});
