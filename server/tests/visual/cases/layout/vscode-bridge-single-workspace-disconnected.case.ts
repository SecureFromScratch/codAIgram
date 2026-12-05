import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { closeSingleWorkspaceBridge, openSingleWorkspaceBridgeSettings, SINGLE_WORKSPACE } from './vscode-bridge-single-workspace.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'connects through the settings gear and auto-selects the only workspace',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'While disconnected, the active project settings gear opens bridge pairing. Connecting to a bridge with one workspace auto-selects it and finishes without opening the workspace selection view.' }],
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
      await dialog.waitFor({ state: 'hidden' });
      await page.waitForFunction((uri: string) => window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') === JSON.stringify([uri]), SINGLE_WORKSPACE.uri);
      const selectedUris: string[] = await page.evaluate(() => JSON.parse(window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') ?? '[]') as string[]);
      const expectedSelectedWorkspaceUris: string[] = [SINGLE_WORKSPACE.uri];
      assert.deepEqual(selectedUris, expectedSelectedWorkspaceUris);
    } finally {
      await closeSingleWorkspaceBridge(mock);
    }
  });
}
import type { Locator } from 'playwright';
