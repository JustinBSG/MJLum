import { useEffect, useState, useSyncExternalStore, type ReactNode, type ComponentType } from 'react';
import { router, usePathname } from 'expo-router';
import { View } from 'react-native';
import { Action } from '../components/table-ui';
import { ThemedText } from '../components/themed-text';
import { bindScorekeeper, startRoomSync } from './bind-room';
import { currentRoom, subscribeRoom } from './current-room';
import { boundRoom, subscribeBinding, bindingRevision } from '../cloud-binding';
import { currentAccount, subscribeAccount } from './account';
import { enterRoom, roomToReopen } from './reopen';

export function RoomGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  const room = useSyncExternalStore(subscribeRoom, currentRoom, currentRoom);
  const account = useSyncExternalStore(subscribeAccount, currentAccount, currentAccount);
  useSyncExternalStore(subscribeBinding, bindingRevision, bindingRevision);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const required = path !== '/' && path !== '/settings' && !path.startsWith('/join/');
  useEffect(() => {
    if (!required) return;
    if (!room) {
      const account = currentAccount();
      const last = account && roomToReopen(account.userId, Date.now());
      if (last) enterRoom(account.userId, last);
      else router.replace('/');
      return;
    }
    let live = true;
    let stop = () => {};
    void bindScorekeeper().then(() => { if (live) stop = startRoomSync(); }).catch((reason: unknown) => {
      if (live) setError(reason instanceof Error ? reason.message : '未能連接牌局室。');
    });
    return () => { live = false; stop(); };
  }, [room, required, attempt, account?.accessToken]);
  if (!required) return children;
  if (!room || !boundRoom()) return <View style={{ padding: 24, gap: 16 }}>
    <ThemedText>{error || '正在開啟牌局室…'}</ThemedText>
    <Action label="重試" onPress={() => { setError(''); setAttempt((n) => n + 1); }} />
    <Action label="返回牌局室" onPress={() => router.replace('/')} />
  </View>;
  return children;
}

export function withRoom(Screen: ComponentType) {
  return function AuthorizedRoomScreen() {
    return <RoomGate><Screen /></RoomGate>;
  };
}
