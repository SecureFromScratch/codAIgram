import type { Page } from 'playwright';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse, type TestFlow } from '../../support/mock-bridge.js';
type PageGetByRoleMethodT = Page['getByRole'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'labels flow participants with their class or module and calls with object.method',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Render the structured flow object, declaring class and module fields in the sequence diagram.' }],
  },
};

const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/object-labels.case.flow.json';
const FLOW: TestFlow = {
  testname: 'object labels',
  testType: 'playwright',
  calls: [
    {
      module: 'node:path',
      classOrInterface: 'PlatformPath',
      object: 'path',
      singleton: true,
      calltype: 'module',
      call: 'join',
      line: 1,
      parameters: [
        {
          name: 'paths',
          type: 'string[]',
          value: 'source/index.ts',
        },
      ],
      'return-type': 'string',
    },
    {
      module: 'node:fs/promises',
      // UNTRUST-ALLOW-NULLISH: This synthetic module call has no class or interface owner, and the bridge flow schema explicitly uses null to represent that absence.
      classOrInterface: null,
      object: 'fs',
      singleton: true,
      calltype: 'module',
      call: 'readFile',
      line: 1,
      parameters: [{ name: 'path', type: 'string', value: 'source/index.ts' }],
      'return-type': 'Promise<string>',
    },
  ],
};

export function registerFlowObjectLabelsCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const response: MockTestFlowResponse = {
      projectName: WORKSPACE_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'object-labels',
      flow: FLOW,
    };
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: WORKSPACE_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [response]);
    try {
      await setVisualTests([{
        group: 'diagram',
        name: 'object-labels',
        description: 'shows object and module call labels',
        prompt: 'Render object and module calls.',
        sourceFile: {
          workspaceFolder: WORKSPACE_NAME,
          path: 'tests/object-labels.case.ts'
        },
        modifiedAt: '2026-11-30T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await page.getByRole('button', { name: /object-labels/u }).click();

      const diagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { name: 'Sequence diagram for diagram.object-labels' });
      await diagram.waitFor({ state: 'visible' });
            const assertionValue1: unknown = await diagram.locator('.test-sequence-participant strong').allTextContents();
const assertionValue2: unknown = ['Test', 'PlatformPath', 'node:fs/promises'];
assert.deepEqual(assertionValue1, assertionValue2);
            const assertionValue3: unknown = await diagram.locator('.sequence-message[data-kind="call"] .sequence-message-label').allTextContents();
const assertionValue4: unknown = ['path.join', 'fs.readFile'];
assert.deepEqual(assertionValue3, assertionValue4);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


