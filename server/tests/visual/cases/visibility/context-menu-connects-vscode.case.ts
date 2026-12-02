import type { Locator } from 'playwright';
import { test } from 'node:test';
import { page, setVisualClasses, VISUAL_CLASSES } from '../../test-support.js';

export const TEST_CASE_METADATA: {
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  title: string;
  prompt: {
    availability: string;
    history: { when: string; text: string }[]
  };
} = {
  title: 'opens bridge pairing from a disconnected class context menu',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'When disconnected, a class box context menu offers Connect to VSCode and opens the bridge link dialog when chosen.' }],
  },
};

export function registerContextMenuConnectsVscodeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(VISUAL_CLASSES);
    await page.reload();
    await page.waitForFunction(() => (window as Window & { __app?: { isVscodeBridgeConnected?: () => boolean } }).__app?.isVscodeBridgeConnected?.() === false);

    const className: Locator = page.locator('[data-class-name="ClassDiagram"] text[joint-selector="headerText"]');
    await className.waitFor();
    await className.click({ button: 'right' });
    const menu: Locator = page.getByRole('menu', { name: 'Class actions' });
    await menu.waitFor();
    await menu.getByRole('menuitem', { name: 'Connect to VSCode' }).click();

    const dialog: Locator = page.getByRole('dialog', { name: 'VS Code workspaces' });
    await dialog.waitFor({ state: 'visible' });
    await dialog.getByRole('textbox', { name: 'VS Code bridge link' }).waitFor({ state: 'visible' });
  });
}
