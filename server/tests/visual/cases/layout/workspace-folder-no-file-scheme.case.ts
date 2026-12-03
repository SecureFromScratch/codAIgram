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
            const assertionValue1: unknown = /^file:\/\//i;
assert.doesNotMatch(displayedPath, assertionValue1);
            const assertionValue2: unknown = /^c:\//i;
assert.match(displayedPath, assertionValue2);
    } finally {
      await closeProjectFoldersPopup(setup.mock);
    }
    {
      const setup: { readonly mock: RunningMockBridge; readonly uri: string; } = await connectSingleProjectFolder(SAMPLE_PROJECT_FOLDER);
      try {
                const assertionValue3: unknown = await page.getByRole('dialog', { name: 'VS Code workspaces' }).count();
assert.equal(assertionValue3, 0);
        const selectedUris: string[] = await page.evaluate(() => JSON.parse(window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') ?? '[]') as string[]);
                const assertionValue4: unknown = [setup.uri];
assert.deepEqual(selectedUris, assertionValue4);
                const assertionValue5: unknown = selectedUris[0] ?? '';
const assertionValue6: unknown = /^file:\/\//i;
assert.match(assertionValue5, assertionValue6);
      } finally {
        await closeProjectFoldersPopup(setup.mock);
      }
    }
  });
}
