import { boundRoom } from '../cloud-binding.ts';
import { createMemoryRuleRepository } from './memory-repository.ts';
import type { RuleRepository } from './repository-types.ts';

const memory = createMemoryRuleRepository();

/** In-memory stand-in until a cloud room is bound. A refresh clears the stand-in. */
export function useRuleRepository(): RuleRepository {
  return boundRoom()?.rules ?? memory;
}
