import { useEffect, useState, type ReactNode } from 'react';

import { openingScreen } from '@/flow';
import { currentAccount, subscribeAccount, type SignedInAccount } from './account';
import { LoginScreen } from './login-screen';
import { ProfileScreen } from './profile-screen';
import { restoreSession } from './restore-session';
import { ThemedText } from '@/components/themed-text';

export function EntryGate({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<SignedInAccount | null>(currentAccount());
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => subscribeAccount(() => setAccount(currentAccount())), []);
  useEffect(() => {
    let live = true;
    const restore = () => void restoreSession().then(() => {
      if (live) { setFailed(false); setReady(true); }
    }).catch(() => { if (live) setFailed(true); });
    restore();
    const timer = setInterval(restore, 60000);
    return () => { live = false; clearInterval(timer); };
  }, []);
  if (failed) return <ThemedText>登入服務暫時未能連接，正在重試…</ThemedText>;
  if (!ready) return <ThemedText>正在確認登入…</ThemedText>;
  const screen = openingScreen(account);
  if (screen === 'login') return <LoginScreen />;
  if (screen === 'profile') return <ProfileScreen />;
  return children;
}
