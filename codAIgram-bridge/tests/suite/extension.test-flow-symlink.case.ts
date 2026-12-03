import * as assert from 'node:assert';
import { test } from 'mocha';
import type { TestCaseMetadata } from '../testCaseMetadata';
import type { BridgeApi } from './extension.helpers';
import { requestTestFlow } from './extension.test-flow-path.helpers';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'rejects generated test-flow files reached through a workspace symlink',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/29 00:00', text: 'Reject generated test-flow paths that resolve through a symlink outside the selected workspace.' }],
  },
};

export function registerTestFlowSymlinkCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    const workspaceRoot: string | undefined = process.env.CODAIGRAM_BRIDGE_WORKSPACE_PROJECT_ROOT;
    assert.ok(workspaceRoot, 'the generated test-flow workspace is configured');
    const response: unknown = await requestTestFlow(getApi(), {
      id: 'external-flow',
      workFolders: [workspaceRoot],
      workspaceFolder: 'mock-project',
      filepath: 'cases/external/linked.case.flow.json',
      testName: 'linked-case',
    });
        const assertionValue1: unknown = {
          version: 1,
          type: 'error',
          id: 'external-flow',
          code: 'invalid_test_flow_path',
    };
assert.deepStrictEqual(response, assertionValue1);
  });
}
