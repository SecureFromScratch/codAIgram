import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { closeSingleWorkspaceBridge, openSingleWorkspaceBridgeSettings, SINGLE_WORKSPACE } from './vscode-bridge-single-workspace.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps project settings visible and shows the one connected workspace',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/07 00:00', text: 'When connected to a bridge with one workspace, keep the project settings gear visible and show the workspace folder list when it is opened.' }],
  },
};

export function registerVscodeBridgeSingleWorkspaceConnectedCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { mock, dialog }: Awaited<ReturnType<typeof openSingleWorkspaceBridgeSettings>> = await openSingleWorkspaceBridgeSettings();
    try {
      await page.waitForFunction((uri: string) => window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') === JSON.stringify([uri]), SINGLE_WORKSPACE.uri);
      await dialog.getByRole('button', { name: 'Close VS Code bridge settings' }).click();
      await page.getByRole('combobox', { name: 'Current project' }).hover();
      const settingsButton: Locator = page.getByRole('button', { name: 'Project settings' });
      await settingsButton.waitFor({ state: 'visible' });
      await settingsButton.click();
      await dialog.waitFor({ state: 'visible' });
      const workspaceCheckbox: Locator = dialog.getByRole('checkbox', { name: SINGLE_WORKSPACE.name });
      await workspaceCheckbox.waitFor({ state: 'visible' });
      const workspaceCheckboxIsChecked: boolean = await workspaceCheckbox.isChecked();
      assert.equal(workspaceCheckboxIsChecked, true);
      const selectedUris: string[] = await page.evaluate(() => JSON.parse(window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') ?? '[]') as string[]);
      const expectedSelectedWorkspaceUris: string[] = [SINGLE_WORKSPACE.uri];
      assert.deepEqual(selectedUris, expectedSelectedWorkspaceUris);
    } finally {
      await closeSingleWorkspaceBridge(mock);
    }
  });
}
