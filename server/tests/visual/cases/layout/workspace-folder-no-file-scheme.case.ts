import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { closeProjectFoldersPopup, connectAndOpenProjectFolders, connectSingleProjectFolder, PATH_DISPLAY_PROJECT_FOLDERS, SAMPLE_PROJECT_FOLDER, type ConnectedWorkspacePopup } from '../../semantic-project-folders.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'displays workspace paths without the file URL scheme and retains the source URI',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/20 09:35', text: 'Visual test after successful mock-bridge connection: file folder paths do not contain the file:// prefix.' }],
  },
};

export function registerWorkspaceFolderNoFileSchemeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const setup: ConnectedWorkspacePopup = await connectAndOpenProjectFolders(PATH_DISPLAY_PROJECT_FOLDERS);
    try {
      const displayedPath: string = await setup.dialog.locator('.vscode-workspace-list li .vscode-workspace-path').first().innerText();
      const fileSchemePrefixPattern: RegExp = /^file:\/\//i;
      assert.doesNotMatch(displayedPath, fileSchemePrefixPattern);
      const windowsDrivePathPattern: RegExp = /^c:\//i;
      assert.match(displayedPath, windowsDrivePathPattern);
    } finally {
      await closeProjectFoldersPopup(setup.mock);
    }
    {
      const setup: { readonly mock: RunningMockBridge; readonly uri: string; } = await connectSingleProjectFolder(SAMPLE_PROJECT_FOLDER);
      try {
        const workspaceDialogCountAfterSelection: number = await page.getByRole('dialog', { name: 'VS Code workspaces' }).count();
        assert.equal(workspaceDialogCountAfterSelection, 0);
        const selectedUris: string[] = await page.evaluate(() => JSON.parse(window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') ?? '[]') as string[]);
        const expectedSelectedWorkspaceUris: string[] = [setup.uri];
        assert.deepEqual(selectedUris, expectedSelectedWorkspaceUris);
        const selectedWorkspaceUri: string = selectedUris[0] ?? '';
        const selectedWorkspaceUriSchemePattern: RegExp = /^file:\/\//i;
        assert.match(selectedWorkspaceUri, selectedWorkspaceUriSchemePattern);
      } finally {
        await closeProjectFoldersPopup(setup.mock);
      }
    }
  });
}
