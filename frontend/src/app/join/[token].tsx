import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { createRoomClient } from '@/api';
import { ThemedText } from '@/components/themed-text';
import { currentAccount } from '@/entry/account';
import { readPublicConfig } from '@/entry/public-config';
import { errorCode, openedRoom } from '@/entry/rooms';
import { enterRoom } from '@/entry/reopen';
import { LINK_UNAVAILABLE, linkUnavailable } from '@/entry/share';
import { APP_LOCALE } from '@/locale';

export default function JoinByLinkScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token : '';
  const [notice, setNotice] = useState(() => readPublicConfig() ? '正在進入牌局室…' : LINK_UNAVAILABLE);

  useEffect(() => {
    const account = currentAccount();
    const config = readPublicConfig();
    if (!account || !config || token === '') {
      return;
    }
    const client = createRoomClient(config, undefined, { accessToken: account.accessToken, role: 'player' });
    void client.joinByShare(token).then((result) => {
      const opened = openedRoom(result.body, 'player');
      if (linkUnavailable(result.status, errorCode(result.body)) || result.status !== 200 || !opened) {
        setNotice(LINK_UNAVAILABLE);
        return;
      }
      enterRoom(account.userId, opened);
      router.replace('/table' as Href);
    });
  }, [token]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ThemedText accessibilityLanguage={APP_LOCALE} type="title">
        加入牌局室
      </ThemedText>
      <ThemedText accessibilityLanguage={APP_LOCALE}>{notice}</ThemedText>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 16, maxWidth: 480, alignSelf: 'center', width: '100%' },
});
