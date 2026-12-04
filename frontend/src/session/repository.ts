import { boundRoom } from '../cloud-binding.ts';
import type { SessionRepository } from './repository-types.ts';

/** In-memory stand-in until a cloud room is bound. A refresh clears the stand-in. */
export function useSessionRepository(): SessionRepository {
  const repository = boundRoom()?.sessions;
  if (!repository) throw new Error('The cloud room must load before opening the scorekeeper.');
  return repository;
}
