import type { Page } from 'playwright';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
import { mockFlowCall, removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse } from '../../support/mock-bridge.js';
type PageGetByRoleMethodT = Page['getByRole'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'selects a test flow and reads its call sequence with keyboard activation',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/29 00:00', text: 'Allow keyboard activation of the Tests tab and test rows, then expose the selected sequence diagram call list to assistive technology.' }],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/keyboard.case.flow.json';

export function registerKeyboardFlowSelectionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const testFlowResponse: MockTestFlowResponse = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'keyboard-flow',
      flow: {
        testname: 'keyboard flow',
        testType: 'playwright',
        calls: [mockFlowCall('load', {
          parameters: [
              {
                name: 'input',
                type: 'string',
                value: mockFlowCall('render'),
              },
            ],
        })],
      },
    };
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: WORKSPACE_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [testFlowResponse]);
    try {
      await setVisualTests([{
        group: 'diagram',
        name: 'keyboard-flow',
        description: 'supports keyboard selection',
        prompt: 'Read the flow with keyboard navigation.',
        sourceFile: {
            workspaceFolder: WORKSPACE_NAME,
            path: 'tests/keyboard.case.ts'
          },
        modifiedAt: '2026-11-29T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);

      const testsTab: ReturnType<PageGetByRoleMethodT> = page.getByRole('tab', { name: 'Tests' });
      await testsTab.focus();
      await testsTab.press('Enter');
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      const testRow: ReturnType<PageGetByRoleMethodT> = page.getByRole('button', { name: /keyboard-flow/u });
      await testRow.focus();
      await testRow.press('Enter');

      const diagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { name: 'Sequence diagram for diagram.keyboard-flow' });
      await diagram.waitFor({ state: 'visible' });
       const renderedCallSequence: string[] = await diagram.getByRole('list', { name: 'Call sequence' }).getByRole('listitem').allTextContents();
       const expectedCallSequence: string[] = [
        'Test calls load: load(...)',
        'load calls render: render()',
        'render returns to load: unknown',
        'load returns to Test: unknown',
      ];
       assert.deepEqual(renderedCallSequence, expectedCallSequence);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


