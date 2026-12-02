import type { ReactNode } from 'react';

/** Version 2 keeps the open game in the cloud room. This shell has no local database. */
export function LocalStoreRoot({ children }: { children: ReactNode }) {
  return children;
}
