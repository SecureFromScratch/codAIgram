import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';
import type { MockWorkspace } from '../../support/mock-bridge.js';

const FULL_PATH_WORKSPACE: MockWorkspace = {
  name: 'C:/Users/yariv/Projects/Alpha',
  uri: 'file:///c%3A/Users/yariv/Projects/Alpha',
  index: 0,
} as const;

const OTHER_WORKSPACE: MockWorkspace = {
  name: 'Beta',
  uri: 'file:///c%3A/Users/yariv/Projects/Beta',
  index: 1,
} as const;

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows only the last path element for workspace folders stored with full paths',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Show workspace folder names using only the final path segment while retaining the complete absolute folder location internally.' }],
  },
};

export function registerVscodeBridgeWorkspaceDisplayNameCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await page.evaluate(() => {
      window.localStorage.removeItem('codaigram.vscodeBridgeWorkspaceUris');
      window.localStorage.removeItem('codaigram.vscodeBridgeSession');
    });
    await page.reload();
    const mock: RunningMockBridge = await startMockBridgeWithFolders([FULL_PATH_WORKSPACE, OTHER_WORKSPACE]);
    try {
      await page.getByRole('combobox', { name: 'Current project' }).hover();
      await page.getByRole('button', { name: 'Project settings' }).click();
      const dialog: Locator = page.getByRole('dialog', { name: 'VS Code workspaces' });
      await dialog.getByRole('textbox', { name: 'VS Code bridge link' }).fill(mock.connectionUrl);
      await dialog.getByRole('button', { name: 'Connect' }).click();

      const alphaCheckbox: Locator = dialog.getByRole('checkbox', { name: 'Alpha', exact: true });
      await alphaCheckbox.waitFor({ state: 'visible' });
      const workspaceSelectionButtonLabel: string = await dialog.getByRole('button', { name: 'Cycle selection for Alpha' }).innerText();
      assert.equal(workspaceSelectionButtonLabel, 'Alpha');
      await alphaCheckbox.check();
      await page.waitForFunction((uri: string) => window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') === JSON.stringify([uri]), FULL_PATH_WORKSPACE.uri);
      const storedUris: readonly string[] = await page.evaluate(() => JSON.parse(window.localStorage.getItem('codaigram.vscodeBridgeWorkspaceUris') ?? '[]') as string[]);
      const expectedStoredWorkspaceUris: string[] = [FULL_PATH_WORKSPACE.uri];
      assert.deepEqual(storedUris, expectedStoredWorkspaceUris);
    } finally {
      await page.evaluate(() => window.localStorage.removeItem('codaigram.vscodeBridgeWorkspaceUris'));
      await page.reload();
      await stopMockBridge(mock.process);
      await removeMockBridgeConfig(mock.configPath);
    }
  });
}
import type { Locator } from 'playwright';
