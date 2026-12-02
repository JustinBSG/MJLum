import { useMemo } from 'react';

import { createMemoryRuleRepository } from './memory-repository.ts';
import type { RuleRepository } from './repository-types.ts';

const memory = createMemoryRuleRepository();

/** In-memory stand-in until the cloud room save is connected. A refresh clears it. */
export function useRuleRepository(): RuleRepository {
  return useMemo(() => memory, []);
}
