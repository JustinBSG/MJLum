import { useEffect, useState, type ReactNode } from 'react';

import { openingScreen } from '@/flow';
import { LoginScreen } from './login-screen';
import { currentAccount, subscribeAccount, type SignedInAccount } from './account';

export function EntryGate({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<SignedInAccount | null>(currentAccount());
  useEffect(() => subscribeAccount(() => setAccount(currentAccount())), []);
  if (openingScreen(account !== null) === 'login') return <LoginScreen />;
  return children;
}
