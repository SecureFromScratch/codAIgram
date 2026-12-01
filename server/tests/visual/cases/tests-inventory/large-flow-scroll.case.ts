import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { mockFlowCall, removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponseT } from '../../support/mock-bridge.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps large sequence diagrams scrollable in both directions',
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
const FLOW_CALLS = Array.from({ length: 200 }, (_: unknown, index: number) => mockFlowCall(`worker-${String(index % 20)}`));

export function registerLargeFlowScrollCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const testFlowResponse: MockTestFlowResponseT = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'large-flow',
      flow: { testname: 'large flow', calls: FLOW_CALLS },
    };
    const mockBridge = await startMockBridgeWithFolders([{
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
        sourceFile: { workspaceFolder: WORKSPACE_NAME, path: 'tests/large.case.ts' },
        modifiedAt: '2026-11-29T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await page.getByRole('button', { name: /large-flow/u }).click();

      const diagram: ReturnType<typeof page.getByRole> = page.getByRole('figure', { name: 'Sequence diagram for diagram.large-flow' });
      await diagram.waitFor({ state: 'visible' });
      const initialDimensions: { readonly clientWidth: number; readonly scrollWidth: number; readonly clientHeight: number; readonly scrollHeight: number } = await diagram.evaluate((element: HTMLElement) => ({
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
        clientHeight: element.clientHeight,
        scrollHeight: element.scrollHeight,
      }));
      assert.ok(initialDimensions.scrollWidth > initialDimensions.clientWidth, 'many participants require horizontal scrolling');
      assert.ok(initialDimensions.scrollHeight > initialDimensions.clientHeight, 'many calls require vertical scrolling');
      await diagram.evaluate((element: HTMLElement) => {
        element.scrollLeft = element.scrollWidth;
        element.scrollTop = element.scrollHeight;
      });
      const lastMessage: ReturnType<typeof diagram.locator> = diagram.locator('.sequence-message').last();
      const diagramBox: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null = await diagram.boundingBox();
      const messageBox: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null = await lastMessage.boundingBox();
      assert.ok(diagramBox && messageBox);
      assert.ok(messageBox.x < diagramBox.x + diagramBox.width && messageBox.y < diagramBox.y + diagramBox.height, 'the last call row is reachable after scrolling');
      assert.equal(await diagram.getByRole('list', { name: 'Participants' }).getByRole('listitem').count(), 21);
      assert.equal(await diagram.getByRole('list', { name: 'Call sequence' }).getByRole('listitem').count(), 400);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
