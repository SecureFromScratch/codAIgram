import { describe } from 'node:test';
import { registerVisualLifecycle } from './test-support.js';
import { registerTestHooksAvailableCase } from './cases/test-hooks-available.case.js';

describe('visual test build hooks', () => {
  registerVisualLifecycle();
  registerTestHooksAvailableCase();
});
