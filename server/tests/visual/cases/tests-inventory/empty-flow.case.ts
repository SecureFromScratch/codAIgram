import type { Page } from 'playwright';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse } from '../../support/mock-bridge.js';
type PageGetByTextMethodT = Page['getByText'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows a clear empty state for a selected test with no recorded calls',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'When a selected test has a valid generated flow with no calls, show a clear empty diagram state instead of a blank sequence diagram.' },
    ],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'server/tests/visual/cases/tests-inventory/empty-flow.case.flow.json';

export function registerEmptyTestFlowCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const testFlowResponse: MockTestFlowResponse = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'empty-flow',
      flow: {
        testname: 'empty flow',
        testType: 'playwright',
        calls: [],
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
        name: 'empty-flow',
        description: 'has an empty flow',
        prompt: 'No calls.',
        sourceFile: {
            workspaceFolder: WORKSPACE_NAME,
            path: 'server/tests/visual/cases/tests-inventory/empty-flow.case.ts'
          },
        modifiedAt: '2026-11-29T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /empty-flow/u }).click();

      const emptyState: ReturnType<PageGetByTextMethodT> = page.getByText('No calls were recorded for this test.', { exact: true });
      await emptyState.waitFor({ state: 'visible' });
      const emptyFlowSequenceDiagramCount: number = await page.getByRole('img', { name: 'Sequence diagram for diagram.empty-flow' }).count();
      assert.equal(emptyFlowSequenceDiagramCount, 0);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


