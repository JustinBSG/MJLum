import { useEffect, useState, type ReactNode } from 'react';

import { openingScreen } from '@/flow';
import { currentAccount, subscribeAccount, type SignedInAccount } from './account';
import { LoginScreen } from './login-screen';
import { ProfileScreen } from './profile-screen';

export function EntryGate({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<SignedInAccount | null>(currentAccount());
  useEffect(() => subscribeAccount(() => setAccount(currentAccount())), []);
  const screen = openingScreen(account);
  if (screen === 'login') return <LoginScreen />;
  if (screen === 'profile') return <ProfileScreen />;
  return children;
}
