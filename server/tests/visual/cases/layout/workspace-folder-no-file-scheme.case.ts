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
      assert.doesNotMatch(displayedPath, /^file:\/\//i);
      assert.match(displayedPath, /^c:\//i);
    } finally {
      await closeProjectFoldersPopup(setup.mock);
    }
    {
      const setup: { readonly mock: RunningMockBridge; readonly uri: string; } = await connectSingleProjectFolder(SAMPLE_PROJECT_FOLDER);
      try {
        assert.equal(await page.getByRole('dialog', { name: 'VS Code workspaces' }).count(), 0);
        const selectedUris: string[] = await page.evaluate(() => JSON.parse(window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') ?? '[]') as string[]);
        assert.deepEqual(selectedUris, [setup.uri]);
        assert.match(selectedUris[0] ?? '', /^file:\/\//i);
      } finally {
        await closeProjectFoldersPopup(setup.mock);
      }
    }
  });
}
