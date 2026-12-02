import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const SESSION_KEY = 'auth_session_v1';

export interface AuthSession {
  token: string;
  username: string;
  expires_at: string; // "YYYY-MM-DD HH:MM:SS"
}

/** 登录身份（30天有效）仅加密保存在 iOS 系统钥匙串里 */
export async function getSession(): Promise<AuthSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed?.username || !parsed?.expires_at) return null;
    const expMs = new Date(parsed.expires_at.replace(' ', 'T')).getTime();
    if (Number.isFinite(expMs) && expMs < Date.now()) {
      await SecureStore.deleteItemAsync(SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function saveSession(session: AuthSession): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY);
}

export async function readCache<T>(key: string): Promise<T | null> {
  try {
    const s = await AsyncStorage.getItem('cache:' + key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

export async function writeCache(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem('cache:' + key, JSON.stringify(value));
  } catch {
    // 缓存失败不影响使用
  }
}
