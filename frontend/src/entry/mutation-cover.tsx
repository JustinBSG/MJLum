import { useSyncExternalStore } from 'react';
import { Modal, View } from 'react-native';
import { Action, palette } from '../components/table-ui';
import { ThemedText } from '../components/themed-text';
import { mutationState, subscribeMutations, dismissMutation } from './mutations';
import { bindScorekeeper } from './bind-room';
export function MutationCover() {
  const state = useSyncExternalStore(subscribeMutations, mutationState, mutationState);
  return <>
    {state.phase === 'success' ? <ThemedText accessibilityLiveRegion="polite" style={{ padding: 8 }}>{state.message}</ThemedText> : null}
    <Modal visible={state.phase === 'saving' || state.phase === 'error'} transparent animationType="fade" onRequestClose={() => { if (state.phase === 'error') dismissMutation(); }}>
      <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,.5)', justifyContent: 'center', padding: 24 }}>
        <View style={{ padding: 24, gap: 16, backgroundColor: palette.surface, borderRadius: 20 }}>
          <ThemedText accessibilityLiveRegion="polite">{state.message}</ThemedText>
          {state.phase === 'error' ? <>
            <Action label="重新讀取" onPress={async () => { await bindScorekeeper(); dismissMutation(); }} />
            <Action label="關閉" onPress={dismissMutation} />
          </> : null}
        </View>
      </View>
    </Modal>
  </>;
}
