import { boundRoom } from '../cloud-binding.ts';
import { createMemorySessionRepository } from './memory-repository.ts';
import type { SessionRepository } from './repository-types.ts';

const memory = createMemorySessionRepository();

/** In-memory stand-in until a cloud room is bound. A refresh clears the stand-in. */
export function useSessionRepository(): SessionRepository {
  return boundRoom()?.sessions ?? memory;
}
