import type { Locator, Page } from 'playwright';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';
type PageGetByRoleMethodT = Page['getByRole'];
type SettingsGetByRoleMethodT = Locator['getByRole'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows an explanation when the VS Code bridge connection fails',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'Add a visual test that rejects a VS Code bridge WebSocket handshake and verifies that the settings popup shows a visible, actionable connection error.' },
    ],
  },
};

export function registerVscodeBridgeConnectionFailureCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([]);
    try {
      await page.getByRole('combobox', { name: 'Current project' }).hover();
      await page.getByRole('button', { name: 'Project settings' }).click();
      const settings: ReturnType<PageGetByRoleMethodT> = page.getByRole('dialog', { name: 'VS Code workspaces' });
      const invalidTokenLink: string = mockBridge.connectionUrl.replace('visual-test-token', 'invalid-test-token');
      await settings.getByRole('textbox', { name: 'VS Code bridge link' }).fill(invalidTokenLink);
      await settings.getByRole('button', { name: 'Connect' }).click();

      const connectionError: ReturnType<SettingsGetByRoleMethodT> = settings.getByRole('alert');
      await connectionError.waitFor({ state: 'visible' });
      const errorText: string = (await connectionError.innerText()).trim();
      const websocketHandshakeFailurePattern: RegExp = /could not complete the WebSocket handshake/u;
      assert.match(errorText, websocketHandshakeFailurePattern);
      const bridgeLinkGuidancePattern: RegExp = /current bridge link/u;
      assert.match(errorText, bridgeLinkGuidancePattern);
      const extensionOutputGuidancePattern: RegExp = /CodAIgram Bridge.*Output panel/u;
      assert.match(errorText, extensionOutputGuidancePattern);
      const settingsDialogIsVisible: boolean = await settings.isVisible();
      assert.equal(settingsDialogIsVisible, true);
      const connectButtonIsEnabled: boolean = await settings.getByRole('button', { name: 'Connect' }).isEnabled();
      assert.equal(connectButtonIsEnabled, true);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
