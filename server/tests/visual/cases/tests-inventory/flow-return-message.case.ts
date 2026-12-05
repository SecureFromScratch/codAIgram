import type { Page, Locator } from 'playwright';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse, type TestFlow } from '../../support/mock-bridge.js';
type PageGetByRoleMethodT = Page['getByRole'];
type DiagramLocatorMethodT = Locator['locator'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'renders return-from-call lines labeled with the return type',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Render return arrows from callees back to callers and label them with the call return type.' }],
  },
};

const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/return-message.case.flow.json';
const RETURN_TYPE: string = 'Promise<ReadonlyArray<WorkspaceFolder>>';
const FLOW: TestFlow = {
  testname: 'return message',
  testType: 'playwright',
  calls: [{
    module: 'vscode',
    classOrInterface: 'Workspace',
    object: 'workspace',
    singleton: true,
    calltype: 'module',
    call: 'getWorkspaceFolders',
    line: 1,
    parameters: [],
    'return-type': RETURN_TYPE,
  }],
};

export function registerFlowReturnMessageCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const response: MockTestFlowResponse = {
      projectName: WORKSPACE_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'return-message',
      flow: FLOW,
    };
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: WORKSPACE_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [response]);
    try {
      await setVisualTests([{
        group: 'diagram',
        name: 'return-message',
        description: 'shows the return type above a return arrow',
        prompt: 'Render a return type.',
        sourceFile: {
          workspaceFolder: WORKSPACE_NAME,
          path: 'tests/return-message.case.ts'
        },
        modifiedAt: '2026-11-30T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /return-message/u }).click();

      const diagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { name: 'Sequence diagram for diagram.return-message' });
      await diagram.waitFor({ state: 'visible' });
      const returnMessage: ReturnType<DiagramLocatorMethodT> = diagram.locator('.sequence-message[data-kind="return"]');
      await returnMessage.waitFor({ state: 'visible' });
      const returnMessageSourceParticipant: string | null = await returnMessage.getAttribute('data-from');
      assert.equal(returnMessageSourceParticipant, 'Workspace');
      const returnMessageTargetParticipant: string | null = await returnMessage.getAttribute('data-to');
      assert.equal(returnMessageTargetParticipant, 'Test');
      const returnMessageTypeLabel: string | null = await returnMessage.locator('.sequence-message-label').textContent();
      assert.equal(returnMessageTypeLabel, RETURN_TYPE);
      const arrowBox: Awaited<ReturnType<ReturnType<DiagramLocatorMethodT>['boundingBox']>> = await returnMessage.locator('.sequence-message-arrow').boundingBox();
      const labelBox: Awaited<ReturnType<ReturnType<DiagramLocatorMethodT>['boundingBox']>> = await returnMessage.locator('.sequence-message-label').boundingBox();
      assert.ok(arrowBox && labelBox);
      const returnTypeLabelSitsAboveLine: boolean = labelBox.y + labelBox.height < arrowBox.y;
      assert.ok(returnTypeLabelSitsAboveLine, 'return type text sits above the return line');
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


