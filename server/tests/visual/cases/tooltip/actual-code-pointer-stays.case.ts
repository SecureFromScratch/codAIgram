import type { ActualCodeFixture } from './actual-code-scroll.support.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { cleanupActualCode, showActualCode, SHORT_SOURCE } from './actual-code-scroll.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps the code tooltip visible while the pointer moves within its bounds',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify the tooltip stays open as the pointer moves within its visible bounds.' }],
  },
};

export function registerActualCodePointerStaysCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const fixture: ActualCodeFixture = await showActualCode(SHORT_SOURCE);
    try {
      // UNTRUST-ALLOW-NULLISH: Playwright returns no bounds when the tooltip is not visible; preserve that state for the assertion to report this visual failure.
      const bounds: { x: number; y: number; width: number; height: number; } | null = await fixture.tooltip.boundingBox();
      assert.ok(bounds, 'the code tooltip has visible bounds');
      await page.mouse.move(bounds.x + Math.min(12, bounds.width / 4), bounds.y + Math.min(12, bounds.height / 4));
      await fixture.tooltip.waitFor({ state: 'visible' });
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await fixture.tooltip.waitFor({ state: 'visible' });
      const renderedCodeTooltipText: string | null = await fixture.codeBlock.textContent();
      assert.equal(renderedCodeTooltipText, SHORT_SOURCE);
    } finally {
      await cleanupActualCode(fixture.bridge);
    }
  });
}
