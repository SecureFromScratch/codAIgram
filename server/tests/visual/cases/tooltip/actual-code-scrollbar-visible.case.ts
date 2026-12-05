import type { ActualCodeFixture } from './actual-code-scroll.support.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { cleanupActualCode, showActualCode, LONG_SOURCE } from './actual-code-scroll.support.js';
import type { ActualCodeScrollbarMetrics } from '../../support/visual-test-types.js';

function extractedServerTestCallback025(element: HTMLElement): ActualCodeScrollbarMetrics { return ({
  overflowY: getComputedStyle(element).overflowY,
  scrollHeight: element.scrollHeight,
  clientHeight: element.clientHeight,
}); }



export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows a vertical scrollbar when the actual-code snippet is long',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify long code snippets expose a vertical scrollbar.' }],
  },
};

export function registerActualCodeScrollbarVisibleCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const fixture: ActualCodeFixture = await showActualCode(LONG_SOURCE);
    try {
      const scrollState: ActualCodeScrollbarMetrics = await fixture.codeBlock.evaluate(extractedServerTestCallback025);
      const actualCodeAreaAllowsVerticalScrolling: boolean = scrollState.overflowY === 'auto' || scrollState.overflowY === 'scroll';
      const actualCodeOverflowStyleMessage: string = `code area has vertical scrolling enabled (overflow-y=${scrollState.overflowY})`;
      assert.ok(actualCodeAreaAllowsVerticalScrolling, actualCodeOverflowStyleMessage);
      const actualCodeExceedsVisibleArea: boolean = scrollState.scrollHeight > scrollState.clientHeight;
      assert.ok(actualCodeExceedsVisibleArea, 'long code overflows the visible code area and exposes its scrollbar');
    } finally {
      await cleanupActualCode(fixture.bridge);
    }
  });
}
