import type { ActualCodeFixture } from './actual-code-scroll.support.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { cleanupActualCode, showActualCode, LONG_SOURCE } from './actual-code-scroll.support.js';

function extractedServerTestCallback022(previousScrollTop: number): boolean {
  // UNTRUST-ALLOW-NULLISH: The tooltip content may not be mounted during polling; return false until its code block appears so Playwright reports a useful timeout.
  const element: Element | null = document.querySelector('pre.actual-code-snippet');
  return element instanceof HTMLElement && element.scrollTop > previousScrollTop;
}



export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'scrolls the actual-code scrollbar with the mouse wheel',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify the mouse wheel scrolls long source code within the tooltip.' }],
  },
};

export function registerActualCodeScrollWheelCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const fixture: ActualCodeFixture = await showActualCode(LONG_SOURCE);
    try {
      // UNTRUST-ALLOW-NULLISH: Playwright returns no bounds when the code area is not visible; preserve that state for the assertion to report this visual failure.
      const bounds: { x: number; y: number; width: number; height: number; } | null = await fixture.codeBlock.boundingBox();
      assert.ok(bounds, 'the code area has visible bounds');
      const startScrollTop: number = await fixture.codeBlock.evaluate((element: HTMLElement) => element.scrollTop);
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + Math.min(30, bounds.height / 2));
      await page.mouse.wheel(0, 240);
      await page.waitForFunction(extractedServerTestCallback022, startScrollTop);
      const endScrollTop: number = await fixture.codeBlock.evaluate((element: HTMLElement) => element.scrollTop);
      const mouseWheelAdvancedCodeScrollPosition: boolean = endScrollTop > startScrollTop;
      assert.ok(mouseWheelAdvancedCodeScrollPosition, 'mouse wheel input scrolls the code area');
    } finally {
      await cleanupActualCode(fixture.bridge);
    }
  });
}
