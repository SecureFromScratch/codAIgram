import * as assert from 'node:assert';
import * as path from 'node:path';
import { test } from 'mocha';
import type { TestCaseMetadata } from '../testCaseMetadata';
import type { BridgeApi } from './extension.helpers';
import { requestTestFlow } from './extension.test-flow-path.helpers';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'rejects a workspace root that is not selected or configured',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/29 00:00', text: 'Reject requests for generated flow files under a folder that is not selected or configured as a workspace root.' }],
  },
};

export function registerUnselectedTestFlowWorkspaceCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    const temporaryDirectory: string | undefined = process.env.CODAIGRAM_BRIDGE_TEMP_DIRECTORY;
    assert.ok(temporaryDirectory, 'the temporary fixture root is configured');
    const outsideRoot: string = path.join(temporaryDirectory, 'outside-workspace');
    const response: unknown = await requestTestFlow(getApi(), {
      id: 'unselected-flow',
      workFolders: [outsideRoot],
      workspaceFolder: 'outside-workspace',
      filepath: 'linked.case.flow.json',
      testName: 'linked-case',
    });
        const assertionValue1: unknown = {
          version: 1,
          type: 'error',
          id: 'unselected-flow',
          code: 'test_flow_workspace_not_selected',
    };
assert.deepStrictEqual(response, assertionValue1);
  });
}
