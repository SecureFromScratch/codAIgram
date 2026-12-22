import type { Locator, Page } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { resolve } from 'node:path';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type MockTestFlowResponse, type RunningMockBridge, type TestFlow } from '../../support/mock-bridge.js';

type PageGetByRoleMethodT = Page['getByRole'];

interface AssertionStyle {
  readonly backgroundColor: string;
  readonly borderTopWidth: string;
  readonly borderTopColor: string;
}

function readAssertionStyle(element: HTMLElement): AssertionStyle {
  const style: CSSStyleDeclaration = getComputedStyle(element);
  return {
    backgroundColor: style.backgroundColor,
    borderTopWidth: style.borderTopWidth,
    borderTopColor: style.borderTopColor,
  };
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'renders calls, return values, and assertion breaks from the workspace flow fixture',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/03 00:00', text: 'Use the workspace-folders-project flow fixture to render module and class lifelines, nested argument calls, assigned return names, and full-width assertion boxes.' },
      { when: '2026/12/03 00:00', text: 'Assertion rows should break lifelines, use a pale yellow box with a black border, and resume later calls with participant names.' },
    ],
  },
};

const PROJECT_NAME: string = 'mock-project';
const WORKSPACE_NAME: string = 'mock-project';
const WORKSPACE_PATH: string = 'C:/mock-project';
const FLOW_PATH: string = 'server/tests/visual/fixtures/workspace-folders-project.case.flow.json';
const TEST_FIXTURE_PATH: string = 'server/tests/visual/fixtures/workspace-folders-project.case.flow.json';

export function registerWorkspaceFoldersAssertionDiagramCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const fixtureJson: string = readFileSync(resolve(TEST_FIXTURE_PATH), 'utf8');
    const flow: TestFlow = JSON.parse(fixtureJson) as TestFlow;
    const response: MockTestFlowResponse = {
      projectName: PROJECT_NAME,
      expectedWorkFolders: [WORKSPACE_PATH],
      workspaceFolder: WORKSPACE_NAME,
      filepath: FLOW_PATH,
      group: 'project-scope',
      testName: 'workspace-folders-project',
      flow,
    };
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: WORKSPACE_NAME,
      uri: 'file:///C:/mock-project',
      index: 0,
    }], 0, [], [], [response]);
    try {
      await setVisualTests([{
        group: 'project-scope',
        name: 'workspace-folders-project',
        description: 'workspace request flow with assertion breaks',
        prompt: 'Render calls and assertion boxes.',
        sourceFile: { 
          workspaceFolder: WORKSPACE_NAME, 
          path: 'bridge-protocol/tests/cases/workspace-folders-project.case.ts' },
        modifiedAt: '2026-12-03T00:00:00.000Z',
        flowFile: { workspaceFolder: WORKSPACE_NAME, path: FLOW_PATH },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /workspace-folders-project/u }).click();

      const diagram: ReturnType<PageGetByRoleMethodT> = page.getByRole('figure', { 
        name: 'Sequence diagram for project-scope.workspace-folders-project' });
      await diagram.waitFor({ state: 'visible' });
      const participantNames: string[] = await diagram.locator('.test-sequence-participant strong').allTextContents();
      assert.deepEqual(participantNames, ['Test', 'workspaceSync', 'JSON']);

      const callLabels: string[] = await diagram.locator('.sequence-message[data-kind="call"] .sequence-message-label').allTextContents();
      assert.equal(callLabels.length, 4);
      assert.equal(callLabels[0], 'validateWorkspaceRequest(...)');
      assert.equal(callLabels[1], 'stringify({ version: 1, type: "workspace_folders", id: "folders" })');
      assert.equal(callLabels[2], 'validateWorkspaceRequest(...)');
      const scopedCallContainsSerialization: boolean = callLabels[3]?.includes('stringify({') ?? false;
      assert.ok(scopedCallContainsSerialization);
      const scopedCallContainsProjectName: boolean = callLabels[3]?.includes('projectName: "project-one"') ?? false;
      assert.ok(scopedCallContainsProjectName);

      const returnLabels: string[] = await diagram.locator('.sequence-message[data-kind="return"] .sequence-message-label').allTextContents();
      assert.deepEqual(returnLabels, ['string', 'missingProject', 'string', 'scoped']);

      const assertionBoxes: Locator = diagram.locator('.sequence-assertion-box');
      const assertionLabels: string[] = await assertionBoxes.allTextContents();
      assert.deepEqual(assertionLabels, [
        'missingProject.isErr()',
        'scoped.isOk()',
        'scoped.projectName === "project-one"',
      ]);
      const diagramBox: Awaited<ReturnType<Locator['boundingBox']>> = await diagram.locator('.test-sequence-grid').boundingBox();
      const assertionBox: Awaited<ReturnType<Locator['boundingBox']>> = await assertionBoxes.first().boundingBox();
      assert.ok(diagramBox && assertionBox);
      const assertionBoxWidthMatchesDiagram: boolean = Math.abs(assertionBox.width - diagramBox.width) <= 2;
      assert.ok(assertionBoxWidthMatchesDiagram);
      const assertionStyle: AssertionStyle = await assertionBoxes.first().evaluate(readAssertionStyle);
      assert.equal(assertionStyle.backgroundColor, 'rgb(255, 242, 184)');
      assert.equal(assertionStyle.borderTopWidth, '1px');
      assert.equal(assertionStyle.borderTopColor, 'rgb(23, 23, 23)');

      const resumeNames: string[] = await diagram.locator('.sequence-resume-participant').allTextContents();
      assert.deepEqual(resumeNames, participantNames);
      const accessibleSequence: string[] = await diagram.locator('ol[aria-label="Call sequence"] li').allTextContents();
      assert.deepEqual(accessibleSequence, [
        'Test calls workspaceSync: validateWorkspaceRequest(...)',
        'workspaceSync calls JSON: stringify({ version: 1, type: "workspace_folders", id: "folders" })',
        'JSON returns to workspaceSync: string',
        'workspaceSync returns to Test: missingProject',
        'Assertion: missingProject.isErr()',
        'Flow resumes with participants: Test, workspaceSync, JSON',
        'Test calls workspaceSync: validateWorkspaceRequest(...)',
        'workspaceSync calls JSON: stringify({\n      version: 1,\n      type: "workspace_folders",\n      id: "folders-scoped",\n      projectName: "project-one",\n    })',
        'JSON returns to workspaceSync: string',
        'workspaceSync returns to Test: scoped',
        'Assertion: scoped.isOk()',
        'Assertion: scoped.projectName === "project-one"',
      ]);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
