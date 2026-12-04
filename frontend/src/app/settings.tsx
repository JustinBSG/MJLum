import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { createRoomClient } from '@/api';
import { Action, palette } from '@/components/table-ui';
import { ThemedText } from '@/components/themed-text';
import { currentAccount, signIn, signOut } from '@/entry/account';
import { saveProfile } from '@/auth';
import { accountNameError, graphemes } from '@/entry/profile';
import { readPublicConfig } from '@/entry/public-config';
import { DELETE_ACCOUNT, SAVE_NAME, SETTINGS_TITLE } from '@/entry/settings';
import { APP_LOCALE } from '@/locale';

export default function AccountSettingsScreen() {
  const account = currentAccount();
  const [name, setName] = useState(account?.name ?? '');
  const [notice, setNotice] = useState<string | null>(null);
  const [logo, setLogo] = useState(account?.logo ?? '');

  async function save() {
    const error = accountNameError(name);
    if (error === 'empty') {
      setNotice('請輸入名稱。');
      return;
    }
    if (error === 'too-long') {
      setNotice('名稱要少於 20 個字。');
      return;
    }
    if (graphemes(logo.trim()).length !== 1) { setNotice('標誌請輸入一個字或表情符號。'); return; }
    const client = signedInClient();
    if (!client) {
      setNotice('網站尚未連接登入服務。');
      return;
    }
    const result = await client.renameAccount(name.trim());
    if (result.status !== 200) {
      setNotice('未能更新名稱。');
      return;
    }
    const config = readPublicConfig();
    if (!config || !account) return;
    try { signIn(await saveProfile(config, account, name, logo.trim())); }
    catch { setNotice('未能更新帳戶資料，請再試。'); return; }
    setNotice(null);
  }

  async function remove() {
    const client = signedInClient();
    if (!client) {
      setNotice('網站尚未連接登入服務。');
      return;
    }
    const result = await client.deleteAccount();
    if (result.status !== 200) {
      setNotice('未能刪除帳戶。');
      return;
    }
    signOut();
    router.replace('/' as Href);
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ThemedText accessibilityLanguage={APP_LOCALE} type="title">
        {SETTINGS_TITLE}
      </ThemedText>
      <ThemedText accessibilityLanguage={APP_LOCALE} themeColor="textSecondary">
        名稱和標誌只屬於這個帳戶。可以獨立更改標誌。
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
        <Action label={SAVE_NAME} primary onPress={() => void save()} />
        <TextInput accessibilityLabel="更改標誌" value={logo} onChangeText={setLogo} placeholder="一個字或表情符號" style={styles.input} />
        <Action label="儲存標誌" onPress={() => void save()} />
        {account?.email ? (
          <ThemedText accessibilityLanguage={APP_LOCALE} type="small" themeColor="textSecondary">
            {account.email}
          </ThemedText>
        ) : null}
      </View>
      <Action label={DELETE_ACCOUNT} onPress={() => void remove()} />
      <Action label="返回牌局室" onPress={() => router.replace('/' as Href)} />
      {notice ? <ThemedText accessibilityLanguage={APP_LOCALE}>{notice}</ThemedText> : null}
    </ScrollView>
  );
}

function signedInClient() {
  const signedIn = currentAccount();
  const config = readPublicConfig();
  if (!signedIn || !config) return null;
  return createRoomClient(config, undefined, { accessToken: signedIn.accessToken, role: 'player' });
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
