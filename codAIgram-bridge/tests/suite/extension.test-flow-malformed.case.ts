import * as assert from 'node:assert';
import { test } from 'mocha';
import type { TestCaseMetadata } from '../testCaseMetadata';
import type { BridgeApi } from './extension.helpers';
import { requestTestFlow } from './extension.test-flow-path.helpers';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'reports malformed generated flow JSON as an unreadable flow',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/29 00:00', text: 'Return a stable unreadable-flow error for malformed generated JSON and retain the parse reason in extension logs.' }],
  },
};

export function registerMalformedTestFlowCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    const workspaceRoot: string | undefined = process.env.CODAIGRAM_BRIDGE_WORKSPACE_PROJECT_ROOT;
    assert.ok(workspaceRoot, 'the generated test-flow workspace is configured');
    const response: unknown = await requestTestFlow(getApi(), {
      id: 'malformed-flow',
      workFolders: [workspaceRoot],
      workspaceFolder: 'mock-project',
      filepath: 'cases/malformed.case.flow.json',
      testName: 'malformed-case',
    });
        const assertionValue1: unknown = {
          version: 1,
          type: 'error',
          id: 'malformed-flow',
          code: 'test_flow_read_failed',
    };
assert.deepStrictEqual(response, assertionValue1);
  });
}
