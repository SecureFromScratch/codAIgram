import assert from 'node:assert/strict';
import type { Response } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { GRAPH_LAYOUT_CLASSES } from './graph-layout-priority.case.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const SCROLL_GRAPH_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  ...GRAPH_LAYOUT_CLASSES,
  ...Array.from({ length: 40 }, createScrollBehaviorClass),
]);

function createScrollBehaviorClass(_value: unknown, index: number): ClassDetailsT {
  return onlyForTests.vv_ClassDetails.parse({
    name: `ScrollBehavior${String(index + 1)}`,
    component: '',
    methods: [{ name: 'execute', overloads: [{ args: [] }] }],
    relations: [],
  });
}

interface CanvasScrollMetrics {
  readonly scrollHeight: number;
  readonly clientHeight: number;
  readonly scrollTop: number;
  readonly emptySpaceBelowClasses: number;
  readonly allowedPadding: number;
}

function measureCanvasScroll(element: Element): CanvasScrollMetrics {
  const canvas: HTMLElement = element as HTMLElement;
  canvas.scrollTop = canvas.scrollHeight;
  const canvasTop: number = canvas.getBoundingClientRect().top;
  const classBoxes: NodeListOf<Element> = canvas.querySelectorAll('[data-class-name]');
  let classContentBottom: number = Number.NEGATIVE_INFINITY;
  for (const classBox of classBoxes) {
    const boxBottom: number = classBox.getBoundingClientRect().bottom + canvas.scrollTop - canvasTop;
    classContentBottom = Math.max(classContentBottom, boxBottom);
  }
  return {
    scrollHeight: canvas.scrollHeight,
    clientHeight: canvas.clientHeight,
    scrollTop: canvas.scrollTop,
    emptySpaceBelowClasses: canvas.scrollHeight - classContentBottom,
    allowedPadding: window.innerHeight * 0.02,
  };
}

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

    const scrollMetrics: CanvasScrollMetrics = await page.locator('.canvas').evaluate(measureCanvasScroll);

    assert.ok(scrollMetrics.scrollHeight > scrollMetrics.clientHeight, 'the mixed graph fixture should exercise vertical scrolling');
    assert.equal(scrollMetrics.scrollTop, scrollMetrics.scrollHeight - scrollMetrics.clientHeight, 'the canvas should reach its maximum downward scroll');
    const emptyCanvasFailureMessage: string = `Expected no empty canvas after the bottommost class boxes; found ${String(scrollMetrics.emptySpaceBelowClasses)}px.`;
    assert.ok(scrollMetrics.emptySpaceBelowClasses <= scrollMetrics.allowedPadding, emptyCanvasFailureMessage);
  });
}
