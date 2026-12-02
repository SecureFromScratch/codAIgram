import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import { page, setVisualClasses, VISUAL_CLASSES } from '../../test-support.js';

export const TEST_CASE_METADATA: {
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  title: string;
  prompt: {
    availability: string;
    history: { when: string; text: string }[];
  };
} = {
  title: 'hides bridge-required actions from a class context menu while disconnected',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Right-clicking a class box before connecting to the VS Code bridge must not show actions that require the bridge.' }],
  },
};

export function registerHidesBridgeActionsWhileDisconnectedCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(VISUAL_CLASSES);
    await page.reload();
    await page.waitForFunction(() => (window as Window & { __app?: { isVscodeBridgeConnected?: () => boolean } }).__app?.isVscodeBridgeConnected?.() === false);
    const className: Locator = page.locator('[data-class-name="ClassDiagram"] text[joint-selector="headerText"]');
    await className.waitFor();
    await className.click({ button: 'right' });

    const menu: Locator = page.getByRole('menu', { name: 'Class actions' });
    await menu.waitFor();
    assert.equal(await menu.getByRole('menuitemcheckbox', { name: 'Show actual code' }).count(), 0);
    assert.equal(await menu.getByRole('menuitem', { name: 'Ask about...' }).count(), 0);
    await menu.getByRole('menuitem', { name: 'Show class' }).waitFor();
    await menu.getByRole('menuitem', { name: 'Edit chain' }).waitFor();
  });
}
