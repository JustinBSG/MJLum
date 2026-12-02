import { useMemo } from 'react';

import { createMemorySessionRepository } from './memory-repository.ts';
import type { SessionRepository } from './repository-types.ts';

const memory = createMemorySessionRepository();

/** In-memory stand-in until the cloud room save is connected. A refresh clears it. */
export function useSessionRepository(): SessionRepository {
  return useMemo(() => memory, []);
}
