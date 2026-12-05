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
type CallMessageLocatorMethodT = Locator['locator'];
type CallerLineBoundingBoxMethodT = Locator['boundingBox'];
type CalleeLineBoundingBoxMethodT = Locator['boundingBox'];
type ArrowBoundingBoxMethodT = Locator['boundingBox'];
type LabelBoundingBoxMethodT = Locator['boundingBox'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'aligns and wraps sequence call labels between caller and callee lifelines',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Verify sequence call arrows begin and end on their lifelines, with long call labels wrapping above the arrow.' }],
  },
};

const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/message-layout.case.flow.json';
const FLOW: TestFlow = {
  testname: 'message layout',
  testType: 'playwright',
  calls: [{
    module: 'mock:analysis',
      // UNTRUST-ALLOW-NULLISH: This synthetic free-function call has no declaring class or interface, and the bridge flow schema explicitly uses null to represent that absence.
    classOrInterface: null,
    object: 'veryLongAnalysisServiceObjectName',
    singleton: true,
    calltype: 'module',
    call: 'performAnExtremelyLongOperationWithSeveralSegments',
    line: 1,
    parameters: [],
    'return-type': 'string',
  }],
};

export function registerFlowMessageLayoutCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const response: MockTestFlowResponse = {
      projectName: WORKSPACE_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'message-layout',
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
        name: 'message-layout',
        description: 'aligns a wrapped call label with lifelines',
        prompt: 'Render a long call label.',
        sourceFile: {
          workspaceFolder: WORKSPACE_NAME,
          path: 'tests/message-layout.case.ts'
        },
        modifiedAt: '2026-11-30T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /message-layout/u }).click();

      const diagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { name: 'Sequence diagram for diagram.message-layout' });
      await diagram.waitFor({ state: 'visible' });
      const callMessage: ReturnType<DiagramLocatorMethodT> = diagram.locator('.sequence-message[data-kind="call"]');
      const callerLine: ReturnType<DiagramLocatorMethodT> = diagram.locator('.test-sequence-lifeline[data-participant="Test"]');
      const calleeLine: ReturnType<DiagramLocatorMethodT> = diagram.locator('.test-sequence-lifeline[data-participant="mock:analysis"]');
      const arrow: ReturnType<CallMessageLocatorMethodT> = callMessage.locator('.sequence-message-arrow');
      const label: ReturnType<CallMessageLocatorMethodT> = callMessage.locator('.sequence-message-label');
      const callerBox: Awaited<ReturnType<CallerLineBoundingBoxMethodT>> = await callerLine.boundingBox();
      const calleeBox: Awaited<ReturnType<CalleeLineBoundingBoxMethodT>> = await calleeLine.boundingBox();
      const arrowBox: Awaited<ReturnType<ArrowBoundingBoxMethodT>> = await arrow.boundingBox();
      const labelBox: Awaited<ReturnType<LabelBoundingBoxMethodT>> = await label.boundingBox();
      assert.ok(callerBox && calleeBox && arrowBox && labelBox);
      const callArrowStartsAtCallerLifeline: boolean = Math.abs(arrowBox.x - (callerBox.x + callerBox.width / 2)) <= 1;
      assert.ok(callArrowStartsAtCallerLifeline, 'arrow begins at the caller lifeline');
      const callArrowEndsAtCalleeLifeline: boolean = Math.abs(arrowBox.x + arrowBox.width - (calleeBox.x + calleeBox.width / 2)) <= 1;
      assert.ok(callArrowEndsAtCalleeLifeline, 'arrow ends at the callee lifeline');
      const longCallLabelWraps: boolean = labelBox.height > 20;
      assert.ok(longCallLabelWraps, 'the long object.method label wraps onto multiple lines');
      const wrappedCallLabelSitsAboveArrow: boolean = labelBox.y + labelBox.height < arrowBox.y;
      assert.ok(wrappedCallLabelSitsAboveArrow, 'the wrapped label sits above the call line');
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


