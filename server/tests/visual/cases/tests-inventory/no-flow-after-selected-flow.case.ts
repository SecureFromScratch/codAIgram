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
  title: 'clears the prior diagram when the next selected test has no flow file',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'After viewing one generated test flow, select a test whose inventory metadata has no flowFile and show its unavailable state without leaving the previous diagram visible.' },
    ],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/available.case.flow.json';

export function registerNoFlowAfterSelectedFlowCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const testFlowResponse: MockTestFlowResponse = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'available-flow',
      flow: {
        testname: 'available flow',
        testType: 'playwright',
        calls: [mockFlowCall('loadResult')]
      },
    };
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: WORKSPACE_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [testFlowResponse]);
    try {
      await setVisualTests([
        {
          group: 'diagram',
          name: 'available-flow',
          description: 'has a flow file',
          prompt: 'Show the diagram.',
          sourceFile: {
            workspaceFolder: WORKSPACE_NAME,
            path: 'tests/available.case.ts'
          },
          modifiedAt: '2026-11-29T00:00:00.000Z',
          flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
        },
        {
          group: 'diagram',
          name: 'no-flow',
          description: 'has not generated a flow file',
          prompt: 'Explain why the flow is unavailable.',
          sourceFile: {
            workspaceFolder: WORKSPACE_NAME,
            path: 'tests/no-flow.case.ts'
          },
          modifiedAt: '2026-11-29T00:00:00.000Z',
        },
      ]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /available-flow/u }).click();
      const availableDiagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { name: 'Sequence diagram for diagram.available-flow' });
      await availableDiagram.waitFor({ state: 'visible' });
      const availableFlowParticipantNames: string[] = await availableDiagram.locator('.test-sequence-participant').allTextContents();
      const expectedAvailableFlowParticipantNames: string[] = ['Test', 'loadResult'];
      assert.deepEqual(availableFlowParticipantNames, expectedAvailableFlowParticipantNames);

      await page.getByRole('button', { name: /no-flow/u }).click();
      await page.getByText('No generated flow file is listed for this test.', { exact: true }).waitFor({ state: 'visible' });
      const previouslySelectedFlowDiagramCount: number = await page.getByRole('figure', { name: 'Sequence diagram for diagram.available-flow' }).count();
      assert.equal(previouslySelectedFlowDiagramCount, 0);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


