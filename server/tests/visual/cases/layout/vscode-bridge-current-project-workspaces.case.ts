import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { closeProjectFoldersPopup, connectAndOpenProjectFolders, type ConnectedWorkspacePopup } from '../../semantic-project-folders.js';
import type { MockWorkspace } from '../../support/mock-bridge.js';

const CURRENT_PROJECT_FOLDER: MockWorkspace = {
  name: 'mock-project',
  uri: 'file:///workspace/mock-project',
  index: 0,
} as const;

const UNRELATED_PROJECT_FOLDER: MockWorkspace = {
  name: 'another',
  uri: 'file:///workspace/another',
  index: 1,
} as const;

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows only workspace folders relevant to the current project',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'When opening the VS Code workspace folder view, show folders relevant to the currently selected CodAIgram project and omit folders belonging to other projects.' }],
  },
};

export function registerVscodeBridgeCurrentProjectWorkspacesCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const setup: ConnectedWorkspacePopup = await connectAndOpenProjectFolders([
      CURRENT_PROJECT_FOLDER,
      UNRELATED_PROJECT_FOLDER,
    ], [CURRENT_PROJECT_FOLDER.uri]);
    try {
      const selectedProjectName: string = await page.getByRole('combobox', { name: 'Current project' }).inputValue();
      assert.equal(selectedProjectName, 'mock-project');
      const displayedFolders: string[] = await setup.dialog.locator('.vscode-workspace-list > li strong').allTextContents();
      const expectedDisplayedFolderNames: string[] = ['mock-project'];
      assert.deepEqual(displayedFolders, expectedDisplayedFolderNames);
    } finally {
      await closeProjectFoldersPopup(setup.mock);
    }
  });
}
