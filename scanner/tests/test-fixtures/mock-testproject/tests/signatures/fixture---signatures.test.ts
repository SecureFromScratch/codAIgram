import { describe } from 'vitest';
import { registerEmptyMembersCase } from './cases/fixture---empty-members.case';
import { registerParameterTooltipCase } from './cases/fixture---parameter-tooltip.case';

describe('method projection', () => {
  registerParameterTooltipCase();
  registerEmptyMembersCase();
});
