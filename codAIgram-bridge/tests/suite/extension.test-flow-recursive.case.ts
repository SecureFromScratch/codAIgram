import * as assert from 'node:assert';
import { test } from 'mocha';
import type { TestCaseMetadata } from '../testCaseMetadata';
import type { BridgeApi } from './extension.helpers';
import { requestTestFlow } from './extension.test-flow-path.helpers';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'rejects a generated flow with an unresolved recursive route',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/29 00:00', text: 'Reject a generated flow whose recursive call route does not point to any call in its call tree.' }],
  },
};

export function registerInvalidRecursiveTestFlowCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    const workspaceRoot: string | undefined = process.env.CODAIGRAM_BRIDGE_WORKSPACE_PROJECT_ROOT;
    assert.ok(workspaceRoot, 'the generated test-flow workspace is configured');
    const response: unknown = await requestTestFlow(getApi(), {
      id: 'invalid-flow',
      workFolders: [workspaceRoot],
      workspaceFolder: 'mock-project',
      filepath: 'cases/invalid.case.flow.json',
      testName: 'invalid-case',
    });
        const assertionValue1: unknown = {
          version: 1,
          type: 'error',
          id: 'invalid-flow',
          code: 'invalid_test_flow',
    };
assert.deepStrictEqual(response, assertionValue1);
  });
}
