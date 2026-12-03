import * as assert from 'node:assert';
import * as path from 'node:path';
import { test } from 'mocha';
import type { TestCaseMetadata } from '../testCaseMetadata';
import type { BridgeApi } from './extension.helpers';
import { requestTestFlow } from './extension.test-flow-path.helpers';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'rejects duplicate matching workspace roots',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/29 00:00', text: 'Reject an ambiguous generated-flow request when two selected roots have the same matching workspace name.' }],
  },
};

export function registerDuplicateTestFlowRootsCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    const workspaceRoot: string | undefined = process.env.CODAIGRAM_BRIDGE_WORKSPACE_PROJECT_ROOT;
    assert.ok(workspaceRoot, 'the generated test-flow workspace is configured');
    const duplicateRoot: string = path.join(workspaceRoot, 'packages', 'mock-project');
    const response: unknown = await requestTestFlow(getApi(), {
      id: 'ambiguous-flow',
      workFolders: [workspaceRoot, duplicateRoot],
      workspaceFolder: 'mock-project',
      filepath: 'cases/sample.case.flow.json',
      testName: 'sample-case',
    });
        const assertionValue1: unknown = {
          version: 1,
          type: 'error',
          id: 'ambiguous-flow',
          code: 'ambiguous_test_flow_workspace',
    };
assert.deepStrictEqual(response, assertionValue1);
  });
}
