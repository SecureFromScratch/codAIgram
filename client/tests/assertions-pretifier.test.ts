import { describe } from 'vitest';
import { registerAssertionsPretifierCase } from './assertions-pretifier.case';
import { registerDeepStrictEqualPretifierCase } from './assertions-pretifier-deep-strict-equal.case';
import { registerStrictEqualPretifierCase } from './assertions-pretifier-strict-equal.case';

function registerAssertionRecognitionCases(): void {
  registerAssertionsPretifierCase();
  registerDeepStrictEqualPretifierCase();
  registerStrictEqualPretifierCase();
}

describe('assertion call recognition', registerAssertionRecognitionCases);
