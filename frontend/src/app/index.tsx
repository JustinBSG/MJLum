import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { createRoomClient } from '@/api';
import { Action, palette } from '@/components/table-ui';
import { ThemedText } from '@/components/themed-text';
import { currentAccount } from '@/entry/account';
import { readPublicConfig } from '@/entry/public-config';
import { accountNameError } from '@/entry/profile';
import { CODE_UNAVAILABLE, codeUnavailable, errorCode, listedRooms, openedRoom, type ListedRoom } from '@/entry/rooms';
import { claimLaunchReopen, enterRoom, roomToReopen } from '@/entry/reopen';
import { APP_LOCALE } from '@/locale';

export default function JoinedRoomsScreen() {
  const [rooms, setRooms] = useState<ListedRoom[]>([]);
  const [roomName, setRoomName] = useState('');
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    const account = currentAccount();
    const config = readPublicConfig();
    if (!account || !config) return;
    const client = createRoomClient(config, undefined, { accessToken: account.accessToken, role: 'gm' });
    void client.listRooms().then((result) => {
      if (result.status === 200) setRooms(listedRooms(result.body));
    });
  }, []);

  useFocusEffect(load);

  useEffect(() => {
    const account = currentAccount();
    if (!account || !claimLaunchReopen()) return;
    const room = roomToReopen(account.userId, Date.now());
    if (!room) return;
    enterRoom(account.userId, room);
    router.replace('/table' as Href);
  }, []);

  async function createRoom() {
    const nameError = accountNameError(roomName);
    if (nameError === 'empty') {
      setNotice('請輸入牌局室名稱。');
      return;
    }
    if (nameError === 'too-long') {
      setNotice('牌局室名稱要少於 20 個字。');
      return;
    }
    const client = signedInClient();
    if (!client) {
      setNotice('網站尚未連接登入服務。');
      return;
    }
    const result = await client.createRoom(roomName.trim());
    const opened = openedRoom(result.body, 'gm');
    if (result.status !== 200 || !opened) {
      setNotice('未能建立牌局室。');
      return;
    }
    const account = currentAccount();
    if (account) enterRoom(account.userId, opened);
    router.push('/table' as Href);
  }

  async function enterByCode() {
    const client = signedInClient();
    if (!client) {
      setNotice('網站尚未連接登入服務。');
      return;
    }
    let result;
    try {
      result = await client.checkRoomCode(code.trim());
    } catch {
      setNotice(CODE_UNAVAILABLE);
      return;
    }
    if (codeUnavailable(result.status, errorCode(result.body))) {
      setNotice(CODE_UNAVAILABLE);
      return;
    }
    const opened = openedRoom(result.body, 'player');
    if (result.status !== 200 || !opened) {
      setNotice('未能進入牌局室。');
      return;
    }
    const account = currentAccount();
    if (account) enterRoom(account.userId, opened);
    router.push('/table' as Href);
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ThemedText accessibilityLanguage={APP_LOCALE} type="title">
        牌局室
      </ThemedText>
      <Action label="帳戶設定" onPress={() => router.push('/settings' as Href)} />
      {rooms.length === 0 ? (
        <ThemedText accessibilityLanguage={APP_LOCALE} themeColor="textSecondary">
          未有加入的牌局室。
        </ThemedText>
      ) : (
        rooms.map((room) => (
          <Action
            key={room.roomId}
            label={`${room.roomName} · ${room.role === 'gm' ? 'GM' : '玩家'}`}
            onPress={() => {
              const account = currentAccount();
              if (account) enterRoom(account.userId, room);
              router.push('/table' as Href);
            }}
          />
        ))
      )}
      {notice ? <ThemedText accessibilityLanguage={APP_LOCALE}>{notice}</ThemedText> : null}
      <View style={styles.card}>
        <TextInput
          accessibilityLabel="牌局室名稱"
          value={roomName}
          onChangeText={setRoomName}
          placeholder="牌局室名稱"
          style={styles.input}
        />
        <Action label="建立牌局室" primary onPress={() => void createRoom()} />
      </View>
      <View style={styles.card}>
        <TextInput
          accessibilityLabel="房間碼"
          autoCapitalize="characters"
          value={code}
          onChangeText={setCode}
          placeholder="房間碼"
          style={styles.input}
        />
        <Action label="以房間碼進入" onPress={() => void enterByCode()} />
      </View>
    </ScrollView>
  );
}

function signedInClient() {
  const account = currentAccount();
  const config = readPublicConfig();
  if (!account || !config) return null;
  return createRoomClient(config, undefined, { accessToken: account.accessToken, role: 'player' });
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
