import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { cleanupActualCode, showActualCode, LONG_SOURCE } from './actual-code-scroll.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows a vertical scrollbar when the actual-code snippet is long',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify long code snippets expose a vertical scrollbar.' }],
  },
};

export function registerActualCodeScrollbarVisibleCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const fixture = await showActualCode(LONG_SOURCE);
    try {
      const scrollState = await fixture.codeBlock.evaluate((element: HTMLElement) => ({
        overflowY: getComputedStyle(element).overflowY,
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
      }));
      assert.ok(scrollState.overflowY === 'auto' || scrollState.overflowY === 'scroll', `code area has vertical scrolling enabled (overflow-y=${scrollState.overflowY})`);
      assert.ok(scrollState.scrollHeight > scrollState.clientHeight, 'long code overflows the visible code area and exposes its scrollbar');
    } finally {
      await cleanupActualCode(fixture.bridge);
    }
  });
}
