import type { RunningMockBridge } from '../../support/mock-bridge.js';
import type { Locator } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { closeProjectFoldersPopup, connectAndOpenProjectFolders, connectSingleProjectFolder, PATH_DISPLAY_PROJECT_FOLDERS, SAMPLE_PROJECT_FOLDER, type ConnectedWorkspacePopup } from '../../semantic-project-folders.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'decodes URL characters and preserves the encoded URI for workspace selection',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/20 09:35', text: 'Visual test after successful mock-bridge connection: file folder paths do not contain %XX encodings and are converted back to characters using URL decode.' }],
  },
};

export function registerWorkspaceFolderDecodesCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const setup: ConnectedWorkspacePopup = await connectAndOpenProjectFolders(PATH_DISPLAY_PROJECT_FOLDERS);
    try {
      const displayedPath: string = await setup.dialog.locator('.vscode-workspace-list li .vscode-workspace-path').first().innerText();
      const encodedUrlCharacterPattern: RegExp = /%[0-9a-f]{2}/i;
      assert.doesNotMatch(displayedPath, encodedUrlCharacterPattern);
      const decodedProjectNamePattern: RegExp = /codAIgram/;
      assert.match(displayedPath, decodedProjectNamePattern);
    } finally {
      await closeProjectFoldersPopup(setup.mock);
    }
    {
      const setup: { readonly mock: RunningMockBridge; readonly uri: string; } = await connectSingleProjectFolder(SAMPLE_PROJECT_FOLDER);
      try {
        const connectedSettings: Locator = page.getByRole('dialog', { name: 'VS Code workspaces' });
        await connectedSettings.waitFor({ state: 'visible' });
        await connectedSettings.locator('.vscode-workspace-list').waitFor({ state: 'visible' });
        const selectedUris: string[] = await page.evaluate(() => JSON.parse(window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') ?? '[]') as string[]);
        const expectedSelectedWorkspaceUris: string[] = [setup.uri];
        assert.deepEqual(selectedUris, expectedSelectedWorkspaceUris);
        await connectedSettings.getByRole('button', { name: 'Close VS Code bridge settings' }).click();
        await page.getByRole('combobox', { name: 'Current project' }).hover();
        await page.getByRole('button', { name: 'Project settings' }).waitFor({ state: 'visible' });
      } finally {
        await closeProjectFoldersPopup(setup.mock);
      }
    }
  });
}
