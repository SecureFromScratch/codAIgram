import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { closeProjectFoldersPopup, connectAndOpenProjectFolders, connectSingleProjectFolder, PATH_DISPLAY_PROJECT_FOLDERS, SAMPLE_PROJECT_FOLDER, type ConnectedWorkspacePopup } from '../../semantic-project-folders.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'removes duplicate project suffixes from display paths and retains the source URI',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/20 09:35', text: 'Visual test after successful mock-bridge connection: if a file path terminates with the same folder name as the project, remove that suffix from the displayed file path.' }],
  },
};

export function registerWorkspaceFolderTrimsProjectSuffixCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const setup: ConnectedWorkspacePopup = await connectAndOpenProjectFolders(PATH_DISPLAY_PROJECT_FOLDERS);
    try {
      const displayedPath: string = await setup.dialog.locator('.vscode-workspace-list li .vscode-workspace-path').first().innerText();
      assert.equal(displayedPath, 'c:/Users/yariv/Source/Effective/codAIgram');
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
        const duplicateProjectSuffixPattern: RegExp = /codAIgram\/codAIgram$/i;
        assert.match(selectedWorkspaceUri, duplicateProjectSuffixPattern);
      } finally {
        await closeProjectFoldersPopup(setup.mock);
      }
    }
  });
}
