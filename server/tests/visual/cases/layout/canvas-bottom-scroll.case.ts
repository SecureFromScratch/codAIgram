import assert from 'node:assert/strict';
import type { Response } from 'playwright';
import { test } from 'node:test';
import type { ClassDetails } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { GRAPH_LAYOUT_CLASSES } from './graph-layout-priority.case.js';
import { page, setVisualClasses } from '../../test-support.js';

const SCROLL_GRAPH_CLASSES: readonly ClassDetails[] = [
  ...GRAPH_LAYOUT_CLASSES,
  ...Array.from({ length: 40 }, (_, index: number) : ClassDetails => ({
    name: `ScrollBehavior${String(index + 1)}`,
    component: '',
    methods: [{ name: 'execute', overloads: [[]] }],
    relations: [],
  })),
];

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'limits downward scrolling to the bottommost class boxes',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/07 00:00', text: 'Add a visual test that the diagram can scroll just far enough to show its bottommost class boxes and has no large empty canvas region below them.' },
    ],
  },
};

export function registerCanvasBottomScrollCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(SCROLL_GRAPH_CLASSES);
    const classesRequest: Promise<Response> = page.waitForResponse((response: Response) =>
      new URL(response.url()).pathname.endsWith('/getClasses') && response.status() === 200);
    await page.reload();
    await classesRequest;
    await page.locator('.canvas [data-class-name="UnconnectedPartialTwo"]').waitFor({ state: 'visible' });

    const scrollMetrics: { scrollHeight: number; clientHeight: number; scrollTop: number; emptySpaceBelowClasses: number; allowedPadding: number } =
      await page.locator('.canvas').evaluate((element: Element) => {
        const canvas: HTMLElement = element as HTMLElement;
        canvas.scrollTop = canvas.scrollHeight;
        const canvasTop: number = canvas.getBoundingClientRect().top;
        const classContentBottom: number = Math.max(...Array.from(canvas.querySelectorAll('[data-class-name]'))
          .map((classBox: Element) => classBox.getBoundingClientRect().bottom + canvas.scrollTop - canvasTop));
        return {
          scrollHeight: canvas.scrollHeight,
          clientHeight: canvas.clientHeight,
          scrollTop: canvas.scrollTop,
          emptySpaceBelowClasses: canvas.scrollHeight - classContentBottom,
          allowedPadding: window.innerHeight * 0.02,
        };
      });

    assert.ok(scrollMetrics.scrollHeight > scrollMetrics.clientHeight, 'the mixed graph fixture should exercise vertical scrolling');
    assert.equal(scrollMetrics.scrollTop, scrollMetrics.scrollHeight - scrollMetrics.clientHeight, 'the canvas should reach its maximum downward scroll');
    assert.ok(
      scrollMetrics.emptySpaceBelowClasses <= scrollMetrics.allowedPadding,
      `Expected no empty canvas after the bottommost class boxes; found ${String(scrollMetrics.emptySpaceBelowClasses)}px.`,
    );
  });
}
