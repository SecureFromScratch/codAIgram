import * as assert from 'node:assert';
import { test } from 'mocha';
import type { TestCaseMetadata } from '../testCaseMetadata';
import type { BridgeApi } from './extension.helpers';
import { requestTestFlow } from './extension.test-flow-path.helpers';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'reports a missing flow file in the selected workspace',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/29 00:00', text: 'Return a stable missing-file error when a selected generated test flow does not exist.' }],
  },
};

export function registerMissingTestFlowCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    const workspaceRoot: string | undefined = process.env.CODAIGRAM_BRIDGE_WORKSPACE_PROJECT_ROOT;
    assert.ok(workspaceRoot, 'the generated test-flow workspace is configured');
    const response: unknown = await requestTestFlow(getApi(), {
      id: 'missing-flow',
      workFolders: [workspaceRoot],
      workspaceFolder: 'mock-project',
      filepath: 'cases/missing.case.flow.json',
      testName: 'missing-case',
    });
        const assertionValue1: unknown = {
          version: 1,
          type: 'error',
          id: 'missing-flow',
          code: 'test_flow_not_found',
    };
assert.deepStrictEqual(response, assertionValue1);
  });
}
