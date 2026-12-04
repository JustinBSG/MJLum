import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import * as Linking from 'expo-linking';

import { requestEmailCode, verifyEmailCode, googleSignInUrl } from '@/auth';
import { Action, palette } from '@/components/table-ui';
import { ThemedText } from '@/components/themed-text';
import { APP_LOCALE } from '@/locale';
import { signIn } from './account';
import { readPublicConfig } from './public-config';

export function LoginScreen() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function google() {
    const config = readPublicConfig();
    if (!config) {
      setNotice('網站尚未連接登入服務。');
      return;
    }
    await Linking.openURL(googleSignInUrl(config, windowLocation()));
  }

  async function sendCode() {
    const config = readPublicConfig();
    if (!config) {
      setNotice('網站尚未連接登入服務。');
      return;
    }
    const address = email.trim();
    if (address === '') {
      setNotice('請輸入電郵。');
      return;
    }
    setBusy(true);
    try {
      await requestEmailCode(config, address);
      setNotice('驗證碼已送出。');
    } catch {
      setNotice('驗證碼未能送出。');
    } finally {
      setBusy(false);
    }
  }

  async function submitCode() {
    const config = readPublicConfig();
    if (!config) {
      setNotice('網站尚未連接登入服務。');
      return;
    }
    const address = email.trim();
    const token = code.trim();
    if (address === '' || token === '') {
      setNotice('請輸入電郵同驗證碼。');
      return;
    }
    setBusy(true);
    try {
      const session = await verifyEmailCode(config, address, token);
      signIn(session);
    } catch {
      setNotice('驗證碼不正確。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ThemedText accessibilityLanguage={APP_LOCALE} type="title">
        登入
      </ThemedText>
      <ThemedText accessibilityLanguage={APP_LOCALE} themeColor="textSecondary">
        使用 Google 帳戶，或者電郵驗證碼。
      </ThemedText>
      <Action label="使用 Google 帳戶" primary disabled={busy} onPress={() => void google()} />
      <View style={styles.card}>
        <TextInput
          accessibilityLabel="電郵"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          placeholder="電郵"
          style={styles.input}
        />
        <Action label="傳送驗證碼" disabled={busy} onPress={() => void sendCode()} />
        <TextInput
          accessibilityLabel="驗證碼"
          autoComplete="one-time-code"
          keyboardType="number-pad"
          value={code}
          onChangeText={setCode}
          placeholder="驗證碼"
          style={styles.input}
        />
        <Action label="以驗證碼登入" primary disabled={busy} onPress={() => void submitCode()} />
      </View>
      {notice ? (
        <ThemedText accessibilityLanguage={APP_LOCALE}>{notice}</ThemedText>
      ) : null}
    </ScrollView>
  );
}

function windowLocation(): string {
  const location = (globalThis as { location?: { origin?: string } }).location;
  return location?.origin ?? 'http://localhost:8081';
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    padding: 24,
    gap: 16,
  },
  card: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    padding: 24,
    gap: 16,
  },
  input: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 18,
    color: palette.ink,
    backgroundColor: palette.background,
  },
});
