import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { closeSingleWorkspaceBridge, openSingleWorkspaceBridgeSettings, SINGLE_WORKSPACE } from './vscode-bridge-single-workspace.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'stores selected workspace folders with absolute paths',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Verify selected VS Code workspace folders are persisted as absolute file locations, not relative paths.' }],
  },
};

export function registerVscodeBridgeWorkspaceAbsolutePathCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { mock, dialog }: Awaited<ReturnType<typeof openSingleWorkspaceBridgeSettings>> = await openSingleWorkspaceBridgeSettings();
    try {
      await dialog.locator('.vscode-workspace-list').waitFor({ state: 'visible' });
      await page.waitForFunction((uri: string) => window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') === JSON.stringify([uri]), SINGLE_WORKSPACE.uri);

      const savedLocations: readonly string[] = await page.evaluate(() => JSON.parse(window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') ?? '[]') as string[]);
      const expectedSavedWorkspaceUris: string[] = [SINGLE_WORKSPACE.uri];
      assert.deepEqual(savedLocations, expectedSavedWorkspaceUris);
      const savedLocation: URL = new URL(savedLocations[0] ?? '');
      assert.equal(savedLocation.protocol, 'file:');
      const savedWorkspacePathIsAbsolute: boolean = savedLocation.pathname.startsWith('/');
      assert.equal(savedWorkspacePathIsAbsolute, true);
      assert.equal(savedLocation.href, SINGLE_WORKSPACE.uri);
      await dialog.getByRole('button', { name: 'Close VS Code bridge settings' }).click();
      await dialog.waitFor({ state: 'hidden' });
    } finally {
      await closeSingleWorkspaceBridge(mock);
    }
  });
}
