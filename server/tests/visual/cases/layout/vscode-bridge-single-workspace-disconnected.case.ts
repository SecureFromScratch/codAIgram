import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { closeSingleWorkspaceBridge, openSingleWorkspaceBridgeSettings, SINGLE_WORKSPACE } from './vscode-bridge-single-workspace.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'connects through settings and keeps the single workspace list open',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/07 00:00', text: 'While disconnected, connect through the settings gear. After a one-folder bridge connects, keep settings open and display the selected workspace.' }],
  },
};

export function registerVscodeBridgeSingleWorkspaceDisconnectedCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await page.evaluate(() => {
      window.localStorage.removeItem('codaigram.vscodeBridgeWorkspaceUris');
      window.localStorage.removeItem('codaigram.vscodeBridgeSession');
    });
    await page.reload();
    await page.getByRole('combobox', { name: 'Current project' }).hover();
    const settingsGear: Locator = page.getByRole('button', { name: 'Project settings' });
    const settingsGearIsVisible: boolean = await settingsGear.isVisible();
    assert.equal(settingsGearIsVisible, true);
    const settingsGearIsEnabled: boolean = await settingsGear.isEnabled();
    assert.equal(settingsGearIsEnabled, true);

    const { mock, dialog }: Awaited<ReturnType<typeof openSingleWorkspaceBridgeSettings>> = await openSingleWorkspaceBridgeSettings();
    try {
      await dialog.waitFor({ state: 'visible' });
      await page.waitForFunction((uri: string) => window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') === JSON.stringify([uri]), SINGLE_WORKSPACE.uri);
      const workspaceCheckbox: Locator = dialog.getByRole('checkbox', { name: SINGLE_WORKSPACE.name });
      await workspaceCheckbox.waitFor({ state: 'visible' });
      const workspaceIsSelected: boolean = await workspaceCheckbox.isChecked();
      assert.equal(workspaceIsSelected, true);
      const selectedUris: string[] = await page.evaluate(() => JSON.parse(window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') ?? '[]') as string[]);
      const expectedSelectedWorkspaceUris: string[] = [SINGLE_WORKSPACE.uri];
      assert.deepEqual(selectedUris, expectedSelectedWorkspaceUris);
    } finally {
      await closeSingleWorkspaceBridge(mock);
    }
  });
}
import type { Locator } from 'playwright';
