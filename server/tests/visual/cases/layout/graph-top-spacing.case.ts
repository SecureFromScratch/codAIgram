import assert from 'node:assert/strict';
import type { Locator, Response } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const TOP_SPACING_CLASS: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
  name: 'TopSpacingBehavior',
  component: '',
  methods: [{ name: 'execute', overloads: [{ args: [] }] }],
  relations: [],
});

interface GraphClassBoxTop {
  readonly name: string;
  readonly top: number;
}

function readGraphClassBoxTops(elements: Element[]): GraphClassBoxTop[] {
  const classBoxTops: GraphClassBoxTop[] = [];
  for (const element of elements) {
    const box: Element = element.querySelector('rect[joint-selector="header"], rect[joint-selector="body"]') as Element;
    const bounds: DOMRect = box.getBoundingClientRect();
    // UNTRUST-ALLOW-NULLISH: Classbox elements must have a data-class-name; using an empty string retains an invalid name as an observable test failure without inventing a real class name.
    const name: string = element.getAttribute('data-class-name') ?? '';
    classBoxTops.push({ name, top: bounds.top });
  }
  return classBoxTops;
}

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
    await setVisualClasses([TOP_SPACING_CLASS]);
    const classesRequest: Promise<Response> = page.waitForResponse((response: Response) =>
      new URL(response.url()).pathname.endsWith('/getClasses') && response.status() === 200);
    await page.reload();
    await classesRequest;
    const canvas: Locator = page.locator('.canvas');
    const graphTop: number = await canvas.evaluate((element: Element) => element.getBoundingClientRect().top);
    const classBoxTops: GraphClassBoxTop[] = await page.locator('.canvas [data-class-name]').evaluateAll(readGraphClassBoxTops);
    const topmostClassBoxTop: number = Math.min(...classBoxTops.map((item) : number => item.top));
    const actualSpacing: number = topmostClassBoxTop - graphTop;
    const expectedSpacing: number = await page.evaluate(() => window.innerHeight * 0.01);
    const topSpacingFailureMessage: string = `Expected the topmost class box to start 1vh (${String(expectedSpacing)}px) below the graph top; got ${String(actualSpacing)}px from graph top ${String(graphTop)}: ${JSON.stringify(classBoxTops)}.`;
    const topSpacingWithinTolerance: boolean = Math.abs(actualSpacing - expectedSpacing) <= 2;
    assert.ok(topSpacingWithinTolerance, topSpacingFailureMessage);
  });
}
