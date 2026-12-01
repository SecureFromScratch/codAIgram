import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponseT, type TestFlowT } from '../../support/mock-bridge.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'aligns and wraps sequence call labels between caller and callee lifelines',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Verify sequence call arrows begin and end on their lifelines, with long call labels wrapping above the arrow.' }],
  },
};

const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/message-layout.case.flow.json';
const FLOW: TestFlowT = {
  testname: 'message layout',
  calls: [{
    module: 'mock:analysis',
    classOrInterface: null,
    object: 'veryLongAnalysisServiceObjectName',
    singleton: true,
    calltype: 'module',
    call: 'performAnExtremelyLongOperationWithSeveralSegments',
    parameters: [],
    'return-type': 'string',
  }],
};

export function registerFlowMessageLayoutCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const response: MockTestFlowResponseT = {
      projectName: WORKSPACE_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'message-layout',
      flow: FLOW,
    };
    const mockBridge = await startMockBridgeWithFolders([{
      name: WORKSPACE_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [response]);
    try {
      await setVisualTests([{
        group: 'diagram',
        name: 'message-layout',
        description: 'aligns a wrapped call label with lifelines',
        prompt: 'Render a long call label.',
        sourceFile: { workspaceFolder: WORKSPACE_NAME, path: 'tests/message-layout.case.ts' },
        modifiedAt: '2026-11-30T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await page.getByRole('button', { name: /message-layout/u }).click();

      const diagram: ReturnType<typeof page.getByRole> = page.getByRole('figure', { name: 'Sequence diagram for diagram.message-layout' });
      await diagram.waitFor({ state: 'visible' });
      const callMessage: ReturnType<typeof diagram.locator> = diagram.locator('.sequence-message[data-kind="call"]');
      const callerLine: ReturnType<typeof diagram.locator> = diagram.locator('.test-sequence-lifeline[data-participant="Test"]');
      const calleeLine: ReturnType<typeof diagram.locator> = diagram.locator('.test-sequence-lifeline[data-participant="mock:analysis"]');
      const arrow: ReturnType<typeof callMessage.locator> = callMessage.locator('.sequence-message-arrow');
      const label: ReturnType<typeof callMessage.locator> = callMessage.locator('.sequence-message-label');
      const callerBox: Awaited<ReturnType<typeof callerLine.boundingBox>> = await callerLine.boundingBox();
      const calleeBox: Awaited<ReturnType<typeof calleeLine.boundingBox>> = await calleeLine.boundingBox();
      const arrowBox: Awaited<ReturnType<typeof arrow.boundingBox>> = await arrow.boundingBox();
      const labelBox: Awaited<ReturnType<typeof label.boundingBox>> = await label.boundingBox();
      assert.ok(callerBox && calleeBox && arrowBox && labelBox);
      assert.ok(Math.abs(arrowBox.x - (callerBox.x + callerBox.width / 2)) <= 1, 'arrow begins at the caller lifeline');
      assert.ok(Math.abs(arrowBox.x + arrowBox.width - (calleeBox.x + calleeBox.width / 2)) <= 1, 'arrow ends at the callee lifeline');
      assert.ok(labelBox.height > 20, 'the long object.method label wraps onto multiple lines');
      assert.ok(labelBox.y + labelBox.height < arrowBox.y, 'the wrapped label sits above the call line');
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
