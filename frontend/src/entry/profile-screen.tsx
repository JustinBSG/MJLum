import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Action, palette } from '@/components/table-ui';
import { ThemedText } from '@/components/themed-text';
import { APP_LOCALE } from '@/locale';
import { currentAccount, signIn } from './account';
import { defaultLogo, accountNameError } from './profile';
import { saveProfile } from '../auth';
import { readPublicConfig } from './public-config';

export function ProfileScreen() {
  const [name, setName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const logo = defaultLogo(name);

  async function save() {
    const error = accountNameError(name);
    if (error === 'empty') setNotice('請輸入名稱。');
    else if (error === 'too-long') setNotice('名稱要少於 20 個字。');
    else {
      const account = currentAccount(); const config = readPublicConfig();
      if (!account || !config) return;
      setBusy(true);
      try { signIn(await saveProfile(config, account, name)); }
      catch { setNotice('未能儲存名稱，請再試。'); }
      finally { setBusy(false); }
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ThemedText accessibilityLanguage={APP_LOCALE} type="title">
        你的名稱
      </ThemedText>
      <ThemedText accessibilityLanguage={APP_LOCALE} themeColor="textSecondary">
        第一次登入先要名稱。標誌用名稱的第一個字。
      </ThemedText>
      <View style={styles.card}>
        <View style={styles.logo} accessibilityLabel={logo === '' ? '未有標誌' : `標誌 ${logo}`}>
          <ThemedText style={styles.logoText}>{logo === '' ? '？' : logo}</ThemedText>
        </View>
        <TextInput
          accessibilityLabel="名稱"
          value={name}
          onChangeText={setName}
          placeholder="名稱"
          style={styles.input}
        />
        <Action label="儲存名稱" primary disabled={busy} onPress={() => void save()} />
        {currentAccount()?.email ? (
          <ThemedText accessibilityLanguage={APP_LOCALE} type="small" themeColor="textSecondary">
            {currentAccount()?.email}
          </ThemedText>
        ) : null}
      </View>
      {notice ? <ThemedText accessibilityLanguage={APP_LOCALE}>{notice}</ThemedText> : null}
    </ScrollView>
  );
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
    alignItems: 'flex-start',
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: palette.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { fontSize: 28, fontWeight: '700' },
  input: {
    alignSelf: 'stretch',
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
