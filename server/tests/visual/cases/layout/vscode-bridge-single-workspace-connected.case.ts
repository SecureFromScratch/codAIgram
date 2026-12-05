import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { closeSingleWorkspaceBridge, openSingleWorkspaceBridgeSettings, SINGLE_WORKSPACE } from './vscode-bridge-single-workspace.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'hides project settings when the connected bridge has one selected workspace',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'After connecting to a bridge that has one workspace, auto-select that workspace and hide the project settings gear because there are no folder settings to change.' }],
  },
};

export function registerVscodeBridgeSingleWorkspaceConnectedCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { mock, dialog }: Awaited<ReturnType<typeof openSingleWorkspaceBridgeSettings>> = await openSingleWorkspaceBridgeSettings();
    try {
      await dialog.waitFor({ state: 'hidden' });
      await page.waitForFunction((uri: string) => window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') === JSON.stringify([uri]), SINGLE_WORKSPACE.uri);
      const hiddenProjectSettingsButtonCount: number = await page.getByRole('button', { name: 'Project settings' }).count();
      assert.equal(hiddenProjectSettingsButtonCount, 0);
      const selectedUris: string[] = await page.evaluate(() => JSON.parse(window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') ?? '[]') as string[]);
      const expectedSelectedWorkspaceUris: string[] = [SINGLE_WORKSPACE.uri];
      assert.deepEqual(selectedUris, expectedSelectedWorkspaceUris);
    } finally {
      await closeSingleWorkspaceBridge(mock);
    }
  });
}
