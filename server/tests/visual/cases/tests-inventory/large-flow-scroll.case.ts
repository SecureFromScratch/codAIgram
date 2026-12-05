import type { Page, Locator } from 'playwright';
import type { RunningMockBridge, TestFlowCall } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
import { mockFlowCall, removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse } from '../../support/mock-bridge.js';
import type { ScrollContainerMetrics } from '../../support/visual-test-types.js';

function extractedServerTestCallback019(element: HTMLElement): ScrollContainerMetrics { return ({
  clientWidth: element.clientWidth,
  scrollWidth: element.scrollWidth,
  clientHeight: element.clientHeight,
  scrollHeight: element.scrollHeight,
}); }


type PageGetByRoleMethodT = Page['getByRole'];
type DiagramLocatorMethodT = Locator['locator'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps large sequence diagrams scrollable in both directions',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'Render a sizable valid generated test flow and make sure its participants and call rows remain reachable by horizontal and vertical scrolling.' },
    ],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'tests/large.case.flow.json';
const FLOW_CALLS: TestFlowCall[] = Array.from({ length: 200 }, (_: unknown, index: number) : TestFlowCall => mockFlowCall(`worker-${String(index % 20)}`));

export function registerLargeFlowScrollCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const testFlowResponse: MockTestFlowResponse = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'large-flow',
      flow: {
        testname: 'large flow',
        testType: 'playwright',
        calls: FLOW_CALLS,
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
        name: 'large-flow',
        description: 'has many participants and calls',
        prompt: 'Keep the diagram scrollable.',
        sourceFile: {
          workspaceFolder: WORKSPACE_NAME,
          path: 'tests/large.case.ts'
        },
        modifiedAt: '2026-11-29T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /large-flow/u }).click();

      const diagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { name: 'Sequence diagram for diagram.large-flow' });
      await diagram.waitFor({ state: 'visible' });
      const initialDimensions: ScrollContainerMetrics = await diagram.evaluate(extractedServerTestCallback019);
      const participantListNeedsHorizontalScroll: boolean = initialDimensions.scrollWidth > initialDimensions.clientWidth;
      assert.ok(participantListNeedsHorizontalScroll, 'many participants require horizontal scrolling');
      const callListNeedsVerticalScroll: boolean = initialDimensions.scrollHeight > initialDimensions.clientHeight;
      assert.ok(callListNeedsVerticalScroll, 'many calls require vertical scrolling');
      await diagram.evaluate((element: HTMLElement) => {
        element.scrollLeft = element.scrollWidth;
        element.scrollTop = element.scrollHeight;
      });
      const lastMessage: ReturnType<DiagramLocatorMethodT> = diagram.locator('.sequence-message').last();
      // UNTRUST-ALLOW-NULLISH: Playwright boundingBox returns null whenever a locator has no visible rendered element. Keep that null in the test data so the following explicit assertion fails with a useful missing-diagram message instead of concealing the condition or dereferencing an invalid box.
      const diagramBox: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number
        // UNTRUST-ALLOW-NULLISH: This value is deliberately nullable because Playwright cannot provide bounds for a diagram absent from the rendered page; the assertion below must report that missing UI state.
      } | null = await diagram.boundingBox();
      // UNTRUST-ALLOW-NULLISH: Playwright boundingBox returns null whenever a locator has no visible rendered element. Keep that null in the test data so the following explicit assertion fails with a useful missing-row message instead of concealing the condition or dereferencing an invalid box.
      const messageBox: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number
        // UNTRUST-ALLOW-NULLISH: This value is deliberately nullable because Playwright cannot provide bounds for a message absent from the rendered page; the assertion below must report that missing UI state.
      } | null = await lastMessage.boundingBox();
       assert.ok(diagramBox && messageBox);
       const finalCallRowIsInView: boolean = messageBox.x < diagramBox.x + diagramBox.width && messageBox.y < diagramBox.y + diagramBox.height;
       assert.ok(finalCallRowIsInView, 'the last call row is reachable after scrolling');
       const sequenceParticipantCount: number = await diagram.getByRole('list', { name: 'Participants' }).getByRole('listitem').count();
       assert.equal(sequenceParticipantCount, 21);
       const sequenceCallCount: number = await diagram.getByRole('list', { name: 'Call sequence' }).getByRole('listitem').count();
       assert.equal(sequenceCallCount, 400);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


