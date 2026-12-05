import { describe } from 'vitest';
import { registerAssertionsPretifierCase } from './assertions-pretifier.case';
import { registerDeepStrictEqualPretifierCase } from './assertions-pretifier-deep-strict-equal.case';
import { registerStrictEqualPretifierCase } from './assertions-pretifier-strict-equal.case';

describe('assertion call recognition', () => {
  registerAssertionsPretifierCase();
  registerDeepStrictEqualPretifierCase();
  registerStrictEqualPretifierCase();
});
