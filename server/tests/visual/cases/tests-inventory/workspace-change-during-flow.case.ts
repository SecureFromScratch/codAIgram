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
  title: 'discards a flow response after its workspace selection changes',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'If the selected VS Code workspace changes while the selected test flow is still loading, discard the late response from the previous workspace and show an unavailable state.' },
    ],
  },
};

const PROJECT_NAME: string = 'mock-project';
const SOURCE_WORKSPACE: string = 'alpha';
const SOURCE_PATH: string = 'C:/alpha';
const FLOW_FILE: string = 'tests/alpha.case.flow.json';

export function registerWorkspaceChangeDuringFlowCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const testFlowResponse: MockTestFlowResponse = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [SOURCE_PATH],
      workspaceFolder: SOURCE_WORKSPACE,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'alpha-flow',
      flow: {
        testname: 'alpha flow',
        testType: 'playwright',
        calls: [mockFlowCall('alphaResult')]
      },
      delayMs: 2_000,
    };
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([
      {
          name: SOURCE_WORKSPACE,
          uri: 'file:///C:/alpha',
          index: 0
        },
      { name: 'beta', uri: 'file:///C:/beta', index: 1 },
    ], 0, [], [], [testFlowResponse]);
    try {
      await setVisualTests([{
        group: 'diagram',
        name: 'alpha-flow',
        description: 'belongs to the alpha workspace',
        prompt: 'Keep this selection scoped to alpha.',
        sourceFile: {
            workspaceFolder: SOURCE_WORKSPACE,
            path: 'tests/alpha.case.ts'
          },
        modifiedAt: '2026-11-29T00:00:00.000Z',
        flowFile: { workspaceFolder: SOURCE_WORKSPACE, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl, {
        aiSupportingFolderNames: [],
        workFolderNames: [SOURCE_WORKSPACE],
      });
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /alpha-flow/u }).click();

      const projectSelector: ReturnType<PageGetByRoleMethodT> = page.getByRole('combobox', { name: 'Current project' });
      await projectSelector.hover();
      await page.getByRole('button', { name: 'Project settings' }).click();
      const settings: ReturnType<PageGetByRoleMethodT> = page.getByRole('dialog', { name: 'VS Code workspaces' });
      await settings.getByRole('checkbox', { name: 'beta' }).check();
      await settings.getByRole('checkbox', { name: SOURCE_WORKSPACE }).uncheck();
      await settings.getByRole('button', { name: 'Close VS Code bridge settings' }).click();
      await settings.waitFor({ state: 'hidden' });

      await page.getByText('Workspace selection changed. Select the test again to load its flow.', { exact: true }).waitFor({ state: 'visible' });
      await page.waitForTimeout(2_100);
      const alphaFlowDiagramCountAfterWorkspaceChange: number = await page.getByRole('figure', { name: 'Sequence diagram for diagram.alpha-flow' }).count();
      assert.equal(alphaFlowDiagramCountAfterWorkspaceChange, 0);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


