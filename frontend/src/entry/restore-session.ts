import { oauthSession, validateSession } from '../auth.ts';
import { currentAccount, signIn, signOut } from './account.ts';
import { readPublicConfig } from './public-config.ts';

let restoring: Promise<void> | null = null;
export function restoreSession(): Promise<void> {
  if (restoring) return restoring;
  restoring = restore().finally(() => { restoring = null; });
  return restoring;
}
async function restore(): Promise<void> {
  const config = readPublicConfig();
  if (!config) { if (currentAccount()) signOut(); return; }
  const hash = typeof location !== 'undefined' ? location.hash : '';
  if (hash.includes('access_token=') || hash.includes('error=')) {
    // Remove tokens from the address bar even when validation fails.
    history.replaceState(null, '', location.pathname + location.search);
    const session = await oauthSession(config, hash);
    if (session) signIn(session); else signOut();
    return;
  }
  const account = currentAccount();
  if (!account) return;
  const session = await validateSession(config, account);
  if (session) signIn(session); else signOut();
}
