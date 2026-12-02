import type { Locator } from 'playwright';
import { page } from '../../test-support.js';
import { logAndThrow } from '../../logging.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type RunningMockBridge } from '../../support/mock-bridge.js';
import type { ConnectedWorkspacePopup } from '../../semantic-project-folders.js';
import type { MockWorkspace } from '../../support/mock-bridge.js';

export const SINGLE_WORKSPACE: MockWorkspace = {
  name: 'Only Project',
  uri: 'file:///workspace/only-project',
  index: 0,
} as const;

export async function openSingleWorkspaceBridgeSettings(): Promise<ConnectedWorkspacePopup> {
  await page.evaluate(() => {
    window.localStorage.removeItem('codaigram.vscodeBridgeWorkspaceUris');
    window.localStorage.removeItem('codaigram.vscodeBridgeSession');
  });
  await page.reload();
  const mock: RunningMockBridge = await startMockBridgeWithFolders([SINGLE_WORKSPACE]);
  try {
    await page.getByRole('combobox', { name: 'Current project' }).hover();
    await page.getByRole('button', { name: 'Project settings' }).click();
    const dialog: Locator = page.getByRole('dialog', { name: 'VS Code workspaces' });
    await dialog.getByRole('textbox', { name: 'VS Code bridge link' }).fill(mock.connectionUrl);
    await dialog.getByRole('button', { name: 'Connect' }).click();
    return { mock, dialog };
  } catch (error: unknown) {
    console.error(error);
    await stopMockBridge(mock.process);
    removeMockBridgeConfig(mock.configPath);
    logAndThrow(error instanceof Error ? error : new Error(String(error)));
  }
}

export async function closeSingleWorkspaceBridge(mock: RunningMockBridge): Promise<void> {
  await page.evaluate(() => {
    window.localStorage.removeItem('codaigram.vscodeBridgeWorkspaceUris');
    window.localStorage.removeItem('codaigram.vscodeBridgeSession');
  });
  await page.reload();
  await stopMockBridge(mock.process);
  removeMockBridgeConfig(mock.configPath);
}
