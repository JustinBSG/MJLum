import { boundRoom } from '../cloud-binding.ts';
import type { RuleRepository } from './repository-types.ts';

/** In-memory stand-in until a cloud room is bound. A refresh clears the stand-in. */
export function useRuleRepository(): RuleRepository {
  const repository = boundRoom()?.rules;
  if (!repository) throw new Error('The cloud room must load before opening rules.');
  return repository;
}
