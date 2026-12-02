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
      await dialog.waitFor({ state: 'hidden' });
      await page.waitForFunction((uri: string) => window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') === JSON.stringify([uri]), SINGLE_WORKSPACE.uri);

      const savedLocations: readonly string[] = await page.evaluate(() => JSON.parse(window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') ?? '[]') as string[]);
      assert.deepEqual(savedLocations, [SINGLE_WORKSPACE.uri]);
      const savedLocation: URL = new URL(savedLocations[0] ?? '');
      assert.equal(savedLocation.protocol, 'file:');
      assert.equal(savedLocation.pathname.startsWith('/'), true);
      assert.equal(savedLocation.href, SINGLE_WORKSPACE.uri);
    } finally {
      await closeSingleWorkspaceBridge(mock);
    }
  });
}
