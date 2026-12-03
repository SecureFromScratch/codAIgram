import { describe } from 'vitest';
import { registerAssertionsPretifierCase } from './assertions-pretifier.case';

describe('assertion call recognition', () => {
  registerAssertionsPretifierCase();
});
