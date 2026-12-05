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
  title: 'keeps the latest selected flow when an earlier response arrives late',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'If a second test is selected before the first flow request finishes, a late response for the first selection must not replace the second test diagram.' },
    ],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';

export function registerLateFlowResponseCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: WORKSPACE_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [
      {
          projectName: PROJECT_NAME,
          expectedWorkFolders: [WORKSPACE_PATH],
          workspaceFolder: WORKSPACE_NAME,
          filepath: 'tests/slow.case.flow.json',
          group: 'diagram',
          testName: 'slow-flow',
          flow: {
          testname: 'slow flow',
          testType: 'playwright',
          calls: [mockFlowCall('slowResult')]
        },
          delayMs: 350,
        },
      {
          projectName: PROJECT_NAME,
          expectedWorkFolders: [WORKSPACE_PATH],
          workspaceFolder: WORKSPACE_NAME,
          filepath: 'tests/fast.case.flow.json',
          group: 'diagram',
          testName: 'fast-flow',
          flow: {
            testname: 'fast flow',
            testType: 'playwright',
            calls: [mockFlowCall('fastResult')]
          },
        },
    ]);
    try {
      await setVisualTests([
        {
          group: 'diagram',
          name: 'slow-flow',
          description: 'has a delayed flow response',
          prompt: 'Wait for a slow response.',
          sourceFile: {
            workspaceFolder: WORKSPACE_NAME,
            path: 'tests/slow.case.ts'
          },
          modifiedAt: '2026-11-29T00:00:00.000Z',
          flowFile: {
            workspaceFolder: WORKSPACE_NAME,
            path: 'tests/slow.case.flow.json'
          },
        },
        {
          group: 'diagram',
          name: 'fast-flow',
          description: 'has an immediate flow response',
          prompt: 'Use the latest selection.',
          sourceFile: {
            workspaceFolder: WORKSPACE_NAME,
            path: 'tests/fast.case.ts'
          },
          modifiedAt: '2026-11-29T00:00:00.000Z',
          flowFile: {
            workspaceFolder: WORKSPACE_NAME,
            path: 'tests/fast.case.flow.json'
          },
        },
      ]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /slow-flow/u }).click();
      await page.getByRole('button', { name: /fast-flow/u }).click();

      const fastDiagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { name: 'Sequence diagram for diagram.fast-flow' });
      await fastDiagram.waitFor({ state: 'visible' });
      const participantsInFastFlowDiagram: string[] = await fastDiagram.locator('.test-sequence-participant').allTextContents();
      const expectedFastFlowParticipants: string[] = ['Test', 'fastResult'];
      assert.deepEqual(participantsInFastFlowDiagram, expectedFastFlowParticipants);
      await page.waitForTimeout(500);
      const slowFlowDiagramCount: number = await page.getByRole('figure', { name: 'Sequence diagram for diagram.slow-flow' }).count();
      assert.equal(slowFlowDiagramCount, 0);
      const participantsInSelectedFastFlow: string[] = await page.getByRole('figure', { name: 'Sequence diagram for diagram.fast-flow' }).locator('.test-sequence-participant').allTextContents();
      assert.deepEqual(participantsInSelectedFastFlow, expectedFastFlowParticipants);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


