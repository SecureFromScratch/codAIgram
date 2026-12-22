import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import { page, setVisualClasses, VISUAL_CLASSES } from '../../test-support.js';

interface PointerBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps the class context menu open only over its trigger header or menu',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/08 00:00', text: 'Add a visual test: after opening a class context menu from the class name header, only the triggering header area and the menu itself keep it open; moving the pointer outside their combined area closes it. Escape must also close the menu.' },
    ],
  },
};

export function registerContextMenuPointerBoundaryCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(VISUAL_CLASSES);
    await page.reload();
    const classBox: Locator = page.locator('[data-class-name="ClassDiagram"]');
    await classBox.waitFor();
    const nameHeader: Locator = classBox.locator('text[joint-selector="headerText"], text[joint-selector="label"]').first();
    // UNTRUST-ALLOW-NULLISH: Playwright boundingBox reports null when the class header is detached or hidden; the next assertion makes missing pointer geometry a clear test failure.
    const headerBounds: PointerBounds | null = await nameHeader.boundingBox();
    assert.ok(headerBounds, 'The class name header must be visible for the pointer-boundary test.');
    await page.mouse.click(headerBounds.x + headerBounds.width / 2, headerBounds.y + headerBounds.height / 2, { button: 'right' });

    const contextMenu: Locator = page.getByRole('menu', { name: 'Class actions' });
    await contextMenu.waitFor();
    await page.mouse.move(headerBounds.x + headerBounds.width - 2, headerBounds.y + headerBounds.height / 2);
    await contextMenu.waitFor({ state: 'visible' });

    const firstMenuOption: Locator = contextMenu.getByRole('menuitemcheckbox', { name: 'Show as JSON' });
    await firstMenuOption.hover();
    await contextMenu.waitFor({ state: 'visible' });

    await page.mouse.move(0, 0);
    await contextMenu.waitFor({ state: 'detached' });
    const remainingMenuCount: number = await contextMenu.count();
    assert.equal(remainingMenuCount, 0, 'Moving outside both the triggering header and menu must close the menu.');
  });
}
