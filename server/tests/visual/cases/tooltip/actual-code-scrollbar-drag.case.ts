import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { cleanupActualCode, showActualCode, LONG_SOURCE } from './actual-code-scroll.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'drags the actual-code scrollbar thumb with the mouse',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify the scrollbar thumb can be dragged with the mouse to scroll long source code.' }],
  },
};

export function registerActualCodeScrollbarDragCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const fixture = await showActualCode(LONG_SOURCE);
    try {
      const bounds = await fixture.codeBlock.boundingBox();
      assert.ok(bounds, 'the code area has visible bounds');
      const metrics = await fixture.codeBlock.evaluate((element: HTMLElement) => ({
        clientHeight: element.clientHeight,
        scrollHeight: element.scrollHeight,
        scrollTop: element.scrollTop,
      }));
      assert.ok(metrics.scrollHeight > metrics.clientHeight, 'the code area has a scrollbar');
      const thumbHeight: number = Math.max(12, metrics.clientHeight * metrics.clientHeight / metrics.scrollHeight);
      const scrollbarX: number = bounds.x + bounds.width - 4;
      const thumbCenterY: number = bounds.y + thumbHeight / 2;
      await page.mouse.move(scrollbarX, thumbCenterY);
      await page.mouse.down();
      await page.mouse.move(scrollbarX, bounds.y + bounds.height - thumbHeight / 2, { steps: 6 });
      await page.mouse.up();
      const endScrollTop: number = await fixture.codeBlock.evaluate((element: HTMLElement) => element.scrollTop);
      assert.ok(endScrollTop > metrics.scrollTop, 'dragging the scrollbar thumb scrolls the code area');
    } finally {
      await cleanupActualCode(fixture.bridge);
    }
  });
}
