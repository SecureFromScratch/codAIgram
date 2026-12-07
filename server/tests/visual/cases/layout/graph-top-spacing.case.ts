import assert from 'node:assert/strict';
import type { Locator, Response } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { GRAPH_LAYOUT_CLASSES } from './graph-layout-priority.case.js';
import { page, setVisualClasses } from '../../test-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'places the topmost class box one viewport unit below the graph top',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/07 00:00', text: 'Add a visual test that checks the topmost class box starts 1vh below the graph top, then fix the excessive empty space above the graph.' },
    ],
  },
};

export function registerGraphTopSpacingCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(GRAPH_LAYOUT_CLASSES);
    const classesRequest: Promise<Response> = page.waitForResponse((response: Response) =>
      new URL(response.url()).pathname.endsWith('/getClasses') && response.status() === 200);
    await page.reload();
    await classesRequest;
    const canvas: Locator = page.locator('.canvas');
    const graphTop: number = await canvas.evaluate((element: Element) => element.getBoundingClientRect().top);
    const classBoxTops: { name: string; top: number }[] = await page.locator('.canvas [data-class-name]').evaluateAll((elements: Element[]) =>
      elements.map((element: Element) => {
        const box: Element = element.querySelector('rect[joint-selector="header"], rect[joint-selector="body"]') as Element;
        return { name: element.getAttribute('data-class-name') ?? '', top: box.getBoundingClientRect().top };
      }));
    const topmostClassBoxTop: number = Math.min(...classBoxTops.map((item) => item.top));
    const actualSpacing: number = topmostClassBoxTop - graphTop;
    const expectedSpacing: number = await page.evaluate(() => window.innerHeight * 0.01);
    assert.ok(
      Math.abs(actualSpacing - expectedSpacing) <= 2,
      `Expected the topmost class box to start 1vh (${String(expectedSpacing)}px) below the graph top; got ${String(actualSpacing)}px from graph top ${String(graphTop)}: ${JSON.stringify(classBoxTops)}.`,
    );
  });
}
