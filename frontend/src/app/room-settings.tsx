import { withRoom } from '@/entry/room-gate';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { roomMembers, subscribeMembers, adoptMembers } from '@/entry/room-data';
import { bindScorekeeper, adoptRoomSnapshot } from '@/entry/bind-room';
import { ScrollView, StyleSheet, View } from 'react-native';

import { createRoomClient, type RoomClient } from '@/api';
import { Action, palette } from '@/components/table-ui';
import { ThemedText } from '@/components/themed-text';
import { currentAccount } from '@/entry/account';
import { currentRoom, forgetRoom, gmControlsDisabled, rememberRoom } from '@/entry/current-room';
import { readPublicConfig } from '@/entry/public-config';
import { errorCode, openedRoom } from '@/entry/rooms';
import { APP_LOCALE } from '@/locale';

type Member = { userId: string; name: string; role: 'gm' | 'player'; leftAt: string | null };

function GameRoomSettingsScreen() {
  const room = currentRoom();
  const locked = room ? gmControlsDisabled(room.role) : true;
  const members = useSyncExternalStore(subscribeMembers, roomMembers, roomMembers);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingKick, setPendingKick] = useState<string | null>(null);

  const load = useCallback(() => {
    const client = roomClient();
    const open = currentRoom();
    if (!client || !open) return;
    void client.listMembers(open.roomId).then((result) => {
      if (result.status === 200) adoptMembers(result.body);
    });
  }, []);

  useFocusEffect(load);

  async function leave() {
    const client = roomClient();
    const open = currentRoom();
    if (!client || !open) return;
    const result = await client.leaveRoom(open.roomId);
    if (result.status !== 200) {
      setNotice('未能離開牌局室。');
      return;
    }
    forgetRoom();
    router.replace('/' as Href);
  }

  async function changeRole(member: Member, role: 'gm' | 'player') {
    const client = roomClient();
    const open = currentRoom();
    if (!client || !open || locked) return;
    const result = await client.setMemberRole(open.roomId, member.userId, role);
    if (errorCode(result.body) === 'last_gm') {
      setNotice('牌局室要保留一位 GM。');
      return;
    }
    if (result.status !== 200) {
      setNotice('未能更改身份。');
      return;
    }
    setNotice(null);
    await bindScorekeeper();
    load();
  }

  async function kick(member: Member, confirm: boolean) {
    const client = roomClient();
    const open = currentRoom();
    if (!client || !open || locked) return;
    const result = await client.kickMember(open.roomId, member.userId, confirm);
    if (errorCode(result.body) === 'confirm_delete') {
      setPendingKick(member.userId);
      setNotice('踢走最後一位會刪除整個牌局室。確定繼續？');
      return;
    }
    if (result.status !== 200) {
      setNotice('未能踢出。');
      return;
    }
    setPendingKick(null);
    setNotice(null);
    if (record(result.body).deleted === true) {
      forgetRoom();
      router.replace('/' as Href);
      return;
    }
    load();
  }

  async function issueCode() {
    const client = roomClient();
    const open = currentRoom();
    if (!client || !open || locked) return;
    const result = await client.issueRoomCode(open.roomId);
    const next = openedRoom(result.body, open.role);
    if (result.status !== 200 || !next) {
      setNotice('未能產生房間碼。');
      return;
    }
    rememberRoom({ ...open, roomCode: next.roomCode });
    setNotice(next.roomCode ? `新房間碼 ${next.roomCode}` : null);
  }

  async function closeCode() {
    const client = roomClient();
    const open = currentRoom();
    if (!client || !open || locked || !open.roomCode) return;
    const result = await client.closeRoomCode(open.roomCode);
    if (result.status !== 200) {
      setNotice('未能關閉房間碼。');
      return;
    }
    rememberRoom({ ...open, roomCode: null });
    setNotice('房間碼已關閉。');
  }

  async function clearHistory() {
    const client = roomClient();
    const open = currentRoom();
    if (!client || !open || locked) return;
    const result = await client.clearHistory(open.roomId);
    if (result.status === 200) adoptRoomSnapshot(record(result.body));
    setNotice(result.status === 200 ? '牌局紀錄已清除。' : '未能清除牌局紀錄。');
  }

  async function removeRoom() {
    const client = roomClient();
    const open = currentRoom();
    if (!client || !open || locked) return;
    const result = await client.deleteRoomById(open.roomId);
    if (result.status !== 200) {
      setNotice('未能刪除牌局室。');
      return;
    }
    forgetRoom();
    router.replace('/' as Href);
  }

  const active = members.filter((member) => member.leftAt === null);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ThemedText accessibilityLanguage={APP_LOCALE} type="title">
        牌局室設定
      </ThemedText>
      <ThemedText accessibilityLanguage={APP_LOCALE} themeColor="textSecondary">
        {room ? `${room.roomName}${room.roomCode ? ` · ${room.roomCode}` : ''}` : '請先進入牌局室。'}
      </ThemedText>
      {active.map((member) => (
        <View key={member.userId} style={styles.card}>
          <ThemedText accessibilityLanguage={APP_LOCALE}>{`${member.name || member.userId} · ${member.role === 'gm' ? 'GM' : '玩家'}`}</ThemedText>
          <Action label="設為 GM" disabled={locked || member.role === 'gm'} onPress={() => void changeRole(member, 'gm')} />
          <Action label="設為玩家" disabled={locked || member.role === 'player'} onPress={() => void changeRole(member, 'player')} />
          <Action label="踢出" disabled={locked} onPress={() => void kick(member, pendingKick === member.userId)} />
        </View>
      ))}
      <Action label="離開牌局室" onPress={() => void leave()} />
      <Action label="產生新房間碼" disabled={locked} onPress={() => void issueCode()} />
      <Action label="關閉房間碼" disabled={locked || !room?.roomCode} onPress={() => void closeCode()} />
      <Action label="清除牌局紀錄" disabled={locked} onPress={() => void clearHistory()} />
      <Action label="刪除牌局室" disabled={locked} onPress={() => void removeRoom()} />
      <Action label="返回牌局" onPress={() => router.replace('/table' as Href)} />
      {notice ? <ThemedText accessibilityLanguage={APP_LOCALE}>{notice}</ThemedText> : null}
    </ScrollView>
  );
}

function roomClient(): RoomClient | null {
  const account = currentAccount();
  const config = readPublicConfig();
  const room = currentRoom();
  if (!account || !config || !room) return null;
  return createRoomClient(config, undefined, { accessToken: account.accessToken, role: room.role });
}

function readMembers(body: unknown): Member[] {
  if (!isRecord(body) || !Array.isArray(body.members)) return [];
  return body.members.flatMap((member) => {
    if (!isRecord(member) || typeof member.userId !== 'string') return [];
    if (member.role !== 'gm' && member.role !== 'player') return [];
    return [{
      userId: member.userId,
      name: typeof member.name === 'string' ? member.name : '',
      role: member.role,
      leftAt: typeof member.leftAt === 'string' ? member.leftAt : null,
    }];
  });
}

function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const styles = StyleSheet.create({
  container: { width: '100%', maxWidth: 480, alignSelf: 'center', padding: 24, gap: 16 },
  card: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    padding: 24,
    gap: 12,
  },
});

export default withRoom(GameRoomSettingsScreen);
