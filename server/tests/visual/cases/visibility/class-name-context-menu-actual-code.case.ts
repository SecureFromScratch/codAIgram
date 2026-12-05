import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualClasses, VISUAL_CLASSES } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows the Show actual code checkbox when the class name is right-clicked while connected',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Right-clicking the class name while connected to the bridge shows the actual-code action.' }],
  },
};

export function registerClassNameContextMenuActualCodeCase(): void {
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
      const actualCodeOption: Locator = menu.getByRole('menuitemcheckbox', { name: 'Show actual code' });
      await actualCodeOption.waitFor();
      const actualCodeStartsUnchecked: string | null = await actualCodeOption.getAttribute('aria-checked');
      assert.equal(actualCodeStartsUnchecked, 'false');
      const actualCodeOptionLabel: string = await actualCodeOption.innerText();
      const uncheckedActualCodeOptionPattern: RegExp = /^\u2610\s*Show actual code$/u;
      assert.match(actualCodeOptionLabel, uncheckedActualCodeOptionPattern);
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
