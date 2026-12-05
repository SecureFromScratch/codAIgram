import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
import { mockFlowCall, removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse } from '../../support/mock-bridge.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'clears a selected flow when switching projects',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'Select a test flow in one project, switch to a different project, and ensure the previous project flow is cleared from the Tests view.' },
    ],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/project.case.flow.json';

export function registerProjectSwitchClearsFlowCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const testFlowResponse: MockTestFlowResponse = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'project-flow',
      flow: {
        testname: 'project flow',
        testType: 'playwright',
        calls: [mockFlowCall('projectResult')]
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
        name: 'project-flow',
        description: 'belongs to the current project',
        prompt: 'Show this project flow.',
        sourceFile: {
          workspaceFolder: WORKSPACE_NAME,
          path: 'tests/project.case.ts'
        },
        modifiedAt: '2026-11-29T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
      }]);
      await setVisualTests([{
        group: 'other',
        name: 'other-project-test',
        description: 'belongs to another project',
        prompt: 'Do not show the previous project flow.',
      }], 'another');
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /project-flow/u }).click();
      await page.getByRole('figure', { name: 'Sequence diagram for diagram.project-flow' }).waitFor({ state: 'visible' });

      await page.getByRole('combobox', { name: 'Current project' }).selectOption('another');
      await page.getByRole('button', { name: /other-project-test/u }).waitFor({ state: 'visible' });
      const previousProjectFlowDiagramCount: number = await page.getByRole('figure', { name: 'Sequence diagram for diagram.project-flow' }).count();
      assert.equal(previousProjectFlowDiagramCount, 0);
      const otherProjectFlowDiagramCount: number = await page.getByRole('figure', { name: 'Sequence diagram for other.other-project-test' }).count();
      assert.equal(otherProjectFlowDiagramCount, 0);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


