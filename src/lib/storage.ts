import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const API_KEY_NAME = 'diet_api_key';

/** API 密钥只保存在 iOS 钥匙串里 */
export function getApiKey(): Promise<string | null> {
  return SecureStore.getItemAsync(API_KEY_NAME);
}

export async function setApiKey(value: string): Promise<void> {
  const v = value.trim();
  if (v) await SecureStore.setItemAsync(API_KEY_NAME, v);
  else await SecureStore.deleteItemAsync(API_KEY_NAME);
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
