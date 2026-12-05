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
  title: 'logs and receives the bridge request when a test flow is selected',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'Add a focused visual test proving that selecting a test with flow metadata sends a getTestFlow request through the bridge and renders the returned flow.' },
    ],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/communication.case.flow.json';

export function registerSelectedFlowCommunicationCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: PROJECT_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [{
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: PROJECT_NAME,
      filepath: FLOW_FILE,
      group: 'communication',
      testName: 'selected-flow',
      flow: {
        testname: 'selected flow',
        testType: 'playwright',
        calls: [mockFlowCall('loadFlow')]
      },
    } satisfies MockTestFlowResponse]);
    const browserConsoleMessages: string[] = [];
    page.on('console', (message) : any => browserConsoleMessages.push(message.text()));
    try {
      await setVisualTests([{
        group: 'communication',
        name: 'selected-flow',
        description: 'proves bridge communication',
        prompt: 'Read its flow.',
        sourceFile: {
          workspaceFolder: PROJECT_NAME,
          path: 'tests/communication.case.ts'
        },
        modifiedAt: '2026-11-29T00:00:00.000Z',
        flowFile: { workspaceFolder: PROJECT_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /selected-flow/u }).click();

      const sequenceDiagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { name: 'Sequence diagram for communication.selected-flow' });
      await sequenceDiagram.waitFor({ state: 'visible' });
      const flowRequestWasLogged: boolean = browserConsoleMessages.some((message: string) : unknown => message.includes('Requesting generated test flow from VS Code bridge.'));
      assert.ok(flowRequestWasLogged);
      const bridgeRequestWasLogged: boolean = browserConsoleMessages.some((message: string) : unknown => message.includes('Sending request to VS Code bridge.'));
      assert.ok(bridgeRequestWasLogged);
      const bridgeResponseWasLogged: boolean = browserConsoleMessages.some((message: string) : unknown => message.includes('VS Code bridge response received.'));
      assert.ok(bridgeResponseWasLogged);
      const renderedCallLabels: string[] = await sequenceDiagram.locator('.sequence-message[data-kind="call"] .sequence-message-label').allTextContents();
      const expectedCallLabels: string[] = ['loadFlow()'];
      assert.deepEqual(renderedCallLabels, expectedCallLabels);
    } finally {
      page.removeAllListeners('console');
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


