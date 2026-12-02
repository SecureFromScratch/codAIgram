import type { Page, Locator } from 'playwright';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { mockFlowCall, removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse } from '../../support/mock-bridge.js';
type PageGetByRoleMethodT = Page['getByRole'];
type DiagramLocatorMethodT = Locator['locator'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'renders recursive calls as arrows back to the referenced participant',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'Render a recursive flow call as a return arrow to its referenced participant and expose it in the accessible call sequence.' },
    ],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/recursive.case.flow.json';

export function registerRecursiveFlowCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const recursiveLoad: ReturnType<typeof mockFlowCall> = mockFlowCall('load', { recursiveCall: ['load'] });
    const parseCall: ReturnType<typeof mockFlowCall> = mockFlowCall('parse', { subcalls: [recursiveLoad] });
    const loadCall: ReturnType<typeof mockFlowCall> = mockFlowCall('load', { subcalls: [parseCall] });
    const testFlowResponse: MockTestFlowResponse = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'recursive-flow',
      flow: { testname: 'recursive flow', calls: [loadCall] },
    };
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: WORKSPACE_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [testFlowResponse]);
    try {
      await setVisualTests([{
        group: 'diagram',
        name: 'recursive-flow',
        description: 'returns recursively to load',
        prompt: 'Render recursive calls.',
        sourceFile: {
          workspaceFolder: WORKSPACE_NAME,
          path: 'tests/recursive.case.ts'
        },
        modifiedAt: '2026-11-29T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await page.getByRole('button', { name: /recursive-flow/u }).click();

      const diagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { name: 'Sequence diagram for diagram.recursive-flow' });
      await diagram.waitFor({ state: 'visible' });
      assert.deepEqual(await diagram.locator('.test-sequence-participant').allTextContents(), ['Test', 'load', 'parse']);
      const recursiveMessage: ReturnType<DiagramLocatorMethodT> = diagram.locator('.sequence-message[data-kind="recursive"]');
      assert.equal(await recursiveMessage.getAttribute('data-from'), 'parse');
      assert.equal(await recursiveMessage.getAttribute('data-to'), 'load');
      assert.equal(await recursiveMessage.locator('.sequence-message-arrow').getAttribute('class'), 'sequence-message-arrow left recursive');
      assert.equal(await diagram.getByRole('list', { name: 'Call sequence' }).getByRole('listitem').nth(2).textContent(), 'parse calls load: load (recursive call)');
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
