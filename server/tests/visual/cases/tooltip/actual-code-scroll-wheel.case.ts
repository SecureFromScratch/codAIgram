import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { cleanupActualCode, showActualCode, LONG_SOURCE } from './actual-code-scroll.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'scrolls the actual-code scrollbar with the mouse wheel',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify the mouse wheel scrolls long source code within the tooltip.' }],
  },
};

export function registerActualCodeScrollWheelCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const fixture = await showActualCode(LONG_SOURCE);
    try {
      const bounds = await fixture.codeBlock.boundingBox();
      assert.ok(bounds, 'the code area has visible bounds');
      const startScrollTop: number = await fixture.codeBlock.evaluate((element: HTMLElement) => element.scrollTop);
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + Math.min(30, bounds.height / 2));
      await page.mouse.wheel(0, 240);
      await page.waitForFunction((previousScrollTop: number) => {
        const element: Element | null = document.querySelector('pre.actual-code-snippet');
        return element instanceof HTMLElement && element.scrollTop > previousScrollTop;
      }, startScrollTop);
      const endScrollTop: number = await fixture.codeBlock.evaluate((element: HTMLElement) => element.scrollTop);
      assert.ok(endScrollTop > startScrollTop, 'mouse wheel input scrolls the code area');
    } finally {
      await cleanupActualCode(fixture.bridge);
    }
  });
}
