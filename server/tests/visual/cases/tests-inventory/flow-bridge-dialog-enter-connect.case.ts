import type { Locator, Page } from 'playwright';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualTests } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
import { mockFlowCall, removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse } from '../../support/mock-bridge.js';
type PageGetByRoleMethodT = Page['getByRole'];
type SettingsGetByRoleMethodT = Locator['getByRole'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'connects to the bridge when Enter is pressed in the pairing link field',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Pressing Enter after entering a bridge pairing link should submit the same connection action as the Connect button and retry the selected flow.' }],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/enter-connect.case.flow.json';

export function registerFlowBridgeDialogEnterConnectCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const response: MockTestFlowResponse = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: PROJECT_NAME,
      filepath: FLOW_FILE,
      group: 'pairing',
      testName: 'enter-connect',
      flow: {
        testname: 'enter connects',
        testType: 'playwright',
        calls: [mockFlowCall('loadOnEnter')]
      },
    };
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: PROJECT_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [response]);
    try {
      await setVisualTests([{
        group: 'pairing',
        name: 'enter-connect',
        description: 'connects from the pairing input',
        prompt: 'Show the generated sequence diagram.',
        sourceFile: {
          workspaceFolder: PROJECT_NAME,
          path: 'tests/enter-connect.case.ts'
          },
        modifiedAt: '2026-11-30T00:00:00.000Z',
        flowFile: { workspaceFolder: PROJECT_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /enter-connect/u }).click();

      const settings: ReturnType<PageGetByRoleMethodT> = page.getByRole('dialog', { name: 'VS Code workspaces' });
      await settings.waitFor({ state: 'visible' });
      const linkInput: ReturnType<SettingsGetByRoleMethodT> = settings.getByRole('textbox', { name: 'VS Code bridge link' });
      await linkInput.fill(mockBridge.connectionUrl);
      await linkInput.press('Enter');

      await settings.locator('.vscode-workspace-list').waitFor({ state: 'visible' });
      await settings.getByRole('button', { name: 'Close VS Code bridge settings' }).click();
      await settings.waitFor({ state: 'hidden' });
      const sequenceDiagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { name: 'Sequence diagram for pairing.enter-connect' });
      await sequenceDiagram.waitFor({ state: 'visible' });
       const renderedBridgeCallLabels: string[] = await sequenceDiagram.locator('.sequence-message[data-kind="call"] .sequence-message-label').allTextContents();
       const expectedBridgeCallLabels: string[] = ['loadOnEnter()'];
       assert.deepEqual(renderedBridgeCallLabels, expectedBridgeCallLabels);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


