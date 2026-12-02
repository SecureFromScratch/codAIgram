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
  title: 'offers Ask about from a class member context menu while connected',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Right-clicking a class member while connected to the bridge offers the Ask about action.' }],
  },
};

export function registerMemberContextMenuAskAboutCase(): void {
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
      const method: Locator = page.locator('[data-class-name="ClassDiagram"] [data-method-index="0"]');
      await method.waitFor();
      await method.click({ button: 'right' });

      const menu: Locator = page.getByRole('menu', { name: 'Class actions' });
      await menu.waitFor();
      const askAbout: Locator = menu.getByRole('menuitem', { name: 'Ask about...' });
      await askAbout.waitFor();
      assert.equal(await askAbout.innerText(), 'Ask about...');
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
