import type { Locator } from 'playwright';
import type { MockPromptResponse, MockWorkspace, RunningMockBridge } from '../../support/mock-bridge.js';
import { page } from '../../test-support.js';
import { logVisualEvent } from '../../logging.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';
import type { ConnectedWorkspacePopup } from '../../semantic-project-folders.js';

export const WORKSPACE: MockWorkspace = {
  name: 'CodAIgram',
  uri: 'file:///workspace/codaigram',
  index: 0,
  subfolders: [
    {
      name: 'Project One',
      uri: 'file:///workspace/codaigram/project-one',
      index: 0,
      subfolders: [{
        name: 'Nested Project',
        uri: 'file:///workspace/codaigram/project-one/nested-project',
        index: 0,
      }],
    },
    {
      name: 'Project Two',
      uri: 'file:///workspace/codaigram/project-two',
      index: 1,
    },
  ],
};

export const PROMPT_RESPONSE: MockPromptResponse = {
  prompt: 'Use selected projects',
  response: 'Selected project paths received.',
  expectedCwd: '/workspace/codaigram/project-one',
  expectedWorkFolders: ['/workspace/codaigram/project-one/nested-project', '/workspace/codaigram/project-two'],
};

export async function connectProjectWorkspace(): Promise<ConnectedWorkspacePopup> {
  await page.evaluate(() => {
    window.localStorage.removeItem('codaigram.vscodeBridgeWorkspaceUris');
    window.localStorage.removeItem('codaigram.vscodeBridgeSession');
  });
  await page.reload();
  const mock: RunningMockBridge = await startMockBridgeWithFolders([WORKSPACE], 0, [PROMPT_RESPONSE]);
  try {
    const selector: Locator = page.getByRole('combobox', { name: 'Current project' });
    await selector.waitFor();
    await selector.hover();
    await page.getByRole('button', { name: 'Project settings' }).click();
    const dialog: Locator = page.getByRole('dialog', { name: 'VS Code workspaces' });
    await dialog.getByRole('textbox', { name: 'VS Code bridge link' }).fill(mock.connectionUrl);
    await dialog.getByRole('button', { name: 'Connect' }).click();
    await dialog.getByRole('checkbox', { name: 'CodAIgram' }).waitFor({ state: 'visible' });
    return { mock, dialog };
  } catch (error: unknown) {
    console.error(error);
    logVisualEvent('ERROR', error instanceof Error ? error.stack ?? error.message : String(error));
    await page.reload();
    await stopMockBridge(mock.process);
    removeMockBridgeConfig(mock.configPath);
    // UNTRUST-ALLOW-UNLOGGED-THROW: The caught setup error was logged before cleanup; rethrow it unchanged so Node's test runner reports the original failure and stack trace.
    throw error;
  }
}

export async function cleanupProjectWorkspace(mock: RunningMockBridge): Promise<void> {
  await page.evaluate(() => window.localStorage.removeItem('codaigram.vscodeBridgeWorkspaceUris'));
  await page.reload();
  await stopMockBridge(mock.process);
  removeMockBridgeConfig(mock.configPath);
}
