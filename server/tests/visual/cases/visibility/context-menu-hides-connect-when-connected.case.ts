import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualClasses, VISUAL_CLASSES } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';

export const TEST_CASE_METADATA: {
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  title: string;
  prompt: {
    availability: string;
    history: { when: string; text: string }[]
  };
} = {
  title: 'hides Connect to VSCode from a connected class context menu',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'After connecting to the bridge, a class box context menu should omit the Connect to VSCode action.' }],
  },
};

export function registerContextMenuHidesConnectWhenConnectedCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(VISUAL_CLASSES);
    await page.reload();
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: 'mock-project',
      uri: 'file:///C:/mock-project',
      index: 0
    }]);
    try {
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      const className: Locator = page.locator('[data-class-name="ClassDiagram"] text[joint-selector="headerText"]');
      await className.waitFor();
      await className.click({ button: 'right' });

      const menu: Locator = page.getByRole('menu', { name: 'Class actions' });
      await menu.waitFor();
      assert.equal(await menu.getByRole('menuitem', { name: 'Connect to VSCode' }).count(), 0);
      await menu.getByRole('menuitemcheckbox', { name: 'Show actual code' }).waitFor();
      await menu.getByRole('menuitem', { name: 'Ask about...' }).waitFor();
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
