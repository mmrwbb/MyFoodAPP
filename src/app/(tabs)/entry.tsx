import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Card, Screen, Segmented } from '@/components/ui';
import { api } from '@/lib/api';
import { getApiKey, setApiKey } from '@/lib/storage';
import { useTheme } from '@/lib/theme';

type EntryType = 'record' | 'weight' | 'health';

const TYPES: { label: string; value: EntryType }[] = [
  { label: '饮食记录', value: 'record' },
  { label: '体重/体脂', value: 'weight' },
  { label: '健康消耗', value: 'health' },
];

const TEMPLATES: Record<EntryType, string> = {
  record: JSON.stringify(
    {
      date: new Date().toISOString().slice(0, 10),
      note: '',
      items: [{ meal: 'breakfast', name: '水煮蛋', amount: '1个', calories: 72, protein: 6.3, carbs: 0.4 }],
    },
    null,
    2,
  ),
  weight: JSON.stringify({ records: [{ date: new Date().toISOString().slice(0, 10), weight: 72.5, body_fat: 19.7 }] }, null, 2),
  health: JSON.stringify({ date: new Date().toISOString().slice(0, 10), active_energy: 750, resting_energy: 1720, steps: 9500 }, null, 2),
};

export default function EntryScreen() {
  const t = useTheme();
  const params = useLocalSearchParams<{ type?: string; editDate?: string; prefill?: string }>();
  const [type, setType] = useState<EntryType>('record');
  const [jsonText, setJsonText] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [apiKey, setApiKeyState] = useState('');
  const [savedKey, setSavedKey] = useState(false);

  useEffect(() => {
    getApiKey().then((k) => {
      if (k) {
        setApiKeyState(k);
        setSavedKey(true);
      }
    });
  }, []);

  useEffect(() => {
    if (params.type === 'record' || params.type === 'weight' || params.type === 'health') {
      setType(params.type);
    }
    if (params.prefill) {
      setJsonText(params.prefill);
      setMsg({ text: '已加载数据，修改后点「提交入库」覆盖更新', ok: true });
    } else if (params.editDate) {
      api
        .recordItem(params.editDate)
        .then((d) => {
          setJsonText(JSON.stringify(d, null, 2));
          setMsg({ text: `已加载 ${params.editDate} 的饮食记录`, ok: true });
        })
        .catch((e) => setMsg({ text: '加载失败：' + (e instanceof Error ? e.message : String(e)), ok: false }));
    }
  }, [params.type, params.editDate, params.prefill]);

  // 实时 JSON 预解析提示
  const preview = useMemo(() => {
    const s = jsonText.trim();
    if (!s) return null;
    try {
      const obj = JSON.parse(s);
      if (Array.isArray(obj?.records)) return { ok: true, text: `JSON 有效 · 检测到 ${obj.records.length} 条记录` };
      if (Array.isArray(obj)) return { ok: true, text: `JSON 有效 · 检测到 ${obj.length} 条记录` };
      if (Array.isArray(obj?.items)) {
        const cal = Math.round(obj.items.reduce((a: number, b: any) => a + (Number(b?.calories) || 0), 0));
        return { ok: true, text: `JSON 有效 · ${obj.date ?? ''} 共 ${obj.items.length} 项食物，约 ${cal} kcal` };
      }
      if (obj && typeof obj === 'object') return { ok: true, text: `JSON 有效 · 日期 ${obj.date ?? '未指定'}` };
      return { ok: false, text: 'JSON 根节点需要是对象或数组' };
    } catch {
      return { ok: false, text: 'JSON 语法有误，请检查引号或括号' };
    }
  }, [jsonText]);

  const pasteClipboard = async () => {
    const text = await Clipboard.getStringAsync();
    if (!text) {
      setMsg({ text: '剪贴板为空', ok: false });
      return;
    }
    setJsonText(text.trim());
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const saveKey = async () => {
    await setApiKey(apiKey);
    setSavedKey(!!apiKey.trim());
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setMsg({ text: apiKey.trim() ? '密钥已加密保存到 iOS 钥匙串' : '密钥已清除', ok: true });
  };

  const submit = async () => {
    const key = apiKey.trim();
    if (!key) {
      setMsg({ text: '请先在下方输入并保存管理员密钥', ok: false });
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setMsg({ text: 'JSON 格式错误，请检查括号与引号', ok: false });
      return;
    }

    setSubmitting(true);
    try {
      await setApiKey(key);
      setSavedKey(true);
      if (type === 'record') {
        const res = await api.postRecord(parsed, key);
        const def = res.calorie_deficit !== null ? `，缺口 ${res.calorie_deficit} kcal` : '';
        setMsg({
          text: `入库成功（${res.date}）：总热量 ${res.total_calories} kcal，蛋白 ${res.total_protein}g，碳水 ${res.total_carbs}g${def}，共 ${res.item_count} 项`,
          ok: true,
        });
      } else if (type === 'weight') {
        const res = await api.postWeight(parsed, key);
        setMsg({ text: `体重入库成功：共 ${res.count} 条，最新 ${res.latest}（${res.latest_weight} kg）`, ok: true });
      } else {
        const res = await api.postHealth(parsed, key);
        const def = res.calorie_deficit !== null ? `，缺口 ${res.calorie_deficit} kcal` : '';
        setMsg({ text: `健康数据入库成功（${res.date}）：总消耗 ${res.total_burned} kcal${def}`, ok: true });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setMsg({ text: '提交失败：' + (e instanceof Error ? e.message : String(e)), ok: false });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen title="快速录入" subtitle="直接粘贴 JSON 入库 · 同步至 kofo.top">
      <View style={{ alignItems: 'center' }}>
        <Segmented options={TYPES} value={type} onChange={setType} />
      </View>

      <Card
        title="JSON 数据"
        right={
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Button title="粘贴" icon="clipboard-outline" variant="outline" onPress={pasteClipboard} />
            <Button title="模板" icon="code-slash" variant="outline" onPress={() => setJsonText(TEMPLATES[type])} />
          </View>
        }
      >
        {preview && (
          <View style={[styles.previewPill, { backgroundColor: preview.ok ? t.goodBg : t.badBg }]}>
            <Ionicons name={preview.ok ? 'checkmark-circle' : 'warning'} size={14} color={preview.ok ? t.green : t.red} />
            <Text style={{ fontSize: 12, fontWeight: '600', color: preview.ok ? t.green : t.red, flex: 1 }}>{preview.text}</Text>
          </View>
        )}

        <TextInput
          value={jsonText}
          onChangeText={setJsonText}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={TEMPLATES[type]}
          placeholderTextColor={t.faint}
          style={[styles.textarea, { backgroundColor: t.input, borderColor: t.cardBorder, color: t.text }]}
        />

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <View style={{ flex: 1 }}>
            <Button title={submitting ? '提交中…' : '提交入库'} icon="cloud-upload-outline" onPress={submit} disabled={submitting} />
          </View>
          <Button title="清空" variant="outline" onPress={() => setJsonText('')} />
        </View>

        {msg && (
          <View style={[styles.msgBox, { backgroundColor: msg.ok ? t.goodBg : t.badBg }]}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: msg.ok ? t.green : t.red }}>{msg.text}</Text>
          </View>
        )}
      </Card>

      <Card
        title="管理员密钥"
        subtitle="加密保存于 iPhone 系统钥匙串（SecureStore）"
        right={
          <View style={[styles.keyStatus, { backgroundColor: savedKey ? t.goodBg : t.chip }]}>
            <Ionicons name={savedKey ? 'shield-checkmark' : 'lock-open-outline'} size={13} color={savedKey ? t.green : t.sub} />
            <Text style={{ fontSize: 11, fontWeight: '700', color: savedKey ? t.green : t.sub }}>{savedKey ? '已安全保存' : '未设置'}</Text>
          </View>
        }
      >
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={apiKey}
            onChangeText={setApiKeyState}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="输入 X-API-Key"
            placeholderTextColor={t.faint}
            style={[styles.input, { backgroundColor: t.input, borderColor: t.cardBorder, color: t.text }]}
          />
          <Button title="保存" onPress={saveKey} />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  previewPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, marginBottom: 10 },
  textarea: {
    minHeight: 190,
    maxHeight: 320,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    fontSize: 12,
    textAlignVertical: 'top',
    fontFamily: 'Courier',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  msgBox: { marginTop: 12, padding: 12, borderRadius: 12 },
  keyStatus: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
});
