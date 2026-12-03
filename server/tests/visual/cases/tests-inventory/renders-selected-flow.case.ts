import type { Page, Locator } from 'playwright';
import type { RunningMockBridge, TestFlowCall } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { mockFlowCall, removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse } from '../../support/mock-bridge.js';
type PageGetByRoleMethodT = Page['getByRole'];
type SequenceDiagramLocatorMethodT = Locator['locator'];
type SequenceGridLocatorMethodT = Locator['locator'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'loads the selected generated flow through the bridge and renders its sequence diagram',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'Select a test with a scanner-generated flow path, retrieve the configured flow through the approved bridge client, and show its lifelines and call messages.' },
    ],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_FILE: string = 'server/tests/visual/cases/tests-inventory/selection.case.flow.json';
interface SelectedFlow {
  testname: string;
  testType: 'playwright';
  calls: TestFlowCall[];
}

const FLOW: SelectedFlow = {
  testname: 'renders a class diagram',
  testType: 'playwright',
  calls: [mockFlowCall('loadClasses', {
    parameters: [
      {
        name: 'project',
        type: 'string',
        value: mockFlowCall('fetchClassDetails'),
      },
    ],
  })],
};

export function registerSelectedFlowDiagramCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const testFlowResponse: MockTestFlowResponse = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_FILE,
      group: 'diagram',
      testName: 'renders-class',
      flow: FLOW,
    };
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: WORKSPACE_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [testFlowResponse]);
    try {
      await setVisualTests([{
        group: 'diagram',
        name: 'renders-class',
        description: 'renders a class diagram',
        prompt: 'Render a class diagram.',
        sourceFile: {
          workspaceFolder: WORKSPACE_NAME,
          path: 'server/tests/visual/cases/tests-inventory/selection.case.ts'
        },
        modifiedAt: '2026-11-29T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_FILE },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      const selectedTest: ReturnType<PageGetByRoleMethodT> = page.getByRole('button', { name: /renders-class/u });
      await selectedTest.click();

      const sequenceDiagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { name: 'Sequence diagram for diagram.renders-class' });
      await sequenceDiagram.waitFor({ state: 'visible' });
            const assertionValue1: unknown = await sequenceDiagram.locator('.test-sequence-participant').allTextContents();
const assertionValue2: unknown = ['Test', 'loadClasses', 'fetchClassDetails'];
assert.deepEqual(assertionValue1, assertionValue2);
            const assertionValue3: unknown = await sequenceDiagram.getByRole('list', { name: 'Participants' }).getByRole('listitem').allTextContents();
const assertionValue4: unknown = ['Test', 'loadClasses', 'fetchClassDetails'];
assert.deepEqual(assertionValue3, assertionValue4);
            const assertionValue5: unknown = await sequenceDiagram.getByRole('list', { name: 'Call sequence' }).getByRole('listitem').allTextContents();
const assertionValue6: unknown = [
        'Test calls loadClasses: loadClasses',
        'loadClasses calls fetchClassDetails: fetchClassDetails',
        'fetchClassDetails returns to loadClasses: unknown',
        'loadClasses returns to Test: unknown',
      ];
assert.deepEqual(assertionValue5, assertionValue6);
      const sequenceGrid: ReturnType<SequenceDiagramLocatorMethodT> = sequenceDiagram.locator('.test-sequence-grid');
            const assertionValue7: unknown = await sequenceGrid.locator('.sequence-message').count();
assert.equal(assertionValue7, 4);
      const firstMessage: ReturnType<SequenceGridLocatorMethodT> = sequenceGrid.locator('.sequence-message[data-kind="call"]').first();
            const assertionValue8: unknown = await firstMessage.getAttribute('data-from');
assert.equal(assertionValue8, 'Test');
            const assertionValue9: unknown = await firstMessage.getAttribute('data-to');
assert.equal(assertionValue9, 'loadClasses');
            const assertionValue10: unknown = await firstMessage.locator('.sequence-message-label').textContent();
assert.equal(assertionValue10, 'loadClasses');
      const sourceBox: Awaited<ReturnType<ReturnType<SequenceGridLocatorMethodT>['boundingBox']>> = await sequenceGrid.locator('.test-sequence-lifeline[data-participant="Test"]').boundingBox();
      const targetBox: Awaited<ReturnType<ReturnType<SequenceGridLocatorMethodT>['boundingBox']>> = await sequenceGrid.locator('.test-sequence-lifeline[data-participant="loadClasses"]').boundingBox();
      const arrowBox: Awaited<ReturnType<ReturnType<SequenceGridLocatorMethodT>['boundingBox']>> = await firstMessage.locator('.sequence-message-arrow').boundingBox();
            const assertionValue11: unknown = sourceBox && targetBox && arrowBox;
assert.ok(assertionValue11);
            const assertionValue12: unknown = Math.abs(arrowBox.x - (sourceBox.x + sourceBox.width / 2)) <= 1;
assert.ok(assertionValue12);
            const assertionValue13: unknown = Math.abs(arrowBox.x + arrowBox.width - (targetBox.x + targetBox.width / 2)) <= 1;
assert.ok(assertionValue13);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}


