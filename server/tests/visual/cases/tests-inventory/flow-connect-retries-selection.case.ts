import type { Page } from 'playwright';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualTests } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
import { mockFlowCall, removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse } from '../../support/mock-bridge.js';
type PageGetByRoleMethodT = Page['getByRole'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'opens bridge pairing and retries a selected test flow after connecting',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'When a user selects a test flow while disconnected, open bridge pairing, then automatically retry and render the diagram after they connect.' }],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/pairing-retry.case.flow.json';

export function registerFlowConnectRetriesSelectionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const response: MockTestFlowResponse = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: PROJECT_NAME,
      filepath: FLOW_FILE,
      group: 'pairing',
      testName: 'retries-after-connect',
      flow: {
        testname: 'retries after connect',
        testType: 'playwright',
        calls: [mockFlowCall('loadAfterConnect')]
      },
    };
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: PROJECT_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [response]);
    const browserConsoleMessages: string[] = [];
    page.on('console', (message) : any => browserConsoleMessages.push(message.text()));
    try {
      await setVisualTests([{
        group: 'pairing',
        name: 'retries-after-connect',
        description: 'retries loading after bridge pairing',
        prompt: 'Show the generated sequence diagram.',
        sourceFile: {
          workspaceFolder: PROJECT_NAME,
          path: 'tests/pairing-retry.case.ts'
          },
        modifiedAt: '2026-11-30T00:00:00.000Z',
        flowFile: { workspaceFolder: PROJECT_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /retries-after-connect/u }).click();

      const settings: ReturnType<PageGetByRoleMethodT> = page.getByRole('dialog', { name: 'VS Code workspaces' });
      await settings.waitFor({ state: 'visible' });
      await settings.getByRole('textbox', { name: 'VS Code bridge link' }).fill(mockBridge.connectionUrl);
      await settings.getByRole('button', { name: 'Connect' }).click();
      await settings.locator('.vscode-workspace-list').waitFor({ state: 'visible' });
      await settings.getByRole('button', { name: 'Close VS Code bridge settings' }).click();
      await settings.waitFor({ state: 'hidden' });

      const sequenceDiagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', {
        name: 'Sequence diagram for pairing.retries-after-connect',
      });
      await sequenceDiagram.waitFor({ state: 'visible' });
       const flowRequestWasLogged: boolean = browserConsoleMessages.some((message: string): boolean => message.includes('Requesting generated test flow from VS Code bridge.'));
       assert.ok(flowRequestWasLogged);
       const renderedFlowCallLabels: string[] = await sequenceDiagram.locator('.sequence-message[data-kind="call"] .sequence-message-label').allTextContents();
       const expectedFlowCallLabels: string[] = ['loadAfterConnect()'];
       assert.deepEqual(renderedFlowCallLabels, expectedFlowCallLabels);
    } finally {
      page.removeAllListeners('console');
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


