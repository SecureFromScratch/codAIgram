import assert from 'node:assert/strict';
import type { Response } from 'playwright';
import { test } from 'node:test';
import type { ClassDetails } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';

const STANDALONE_CLASSES: readonly ClassDetails[] = [
  ...Array.from({ length: 8 }, (_, index: number) : ClassDetails => ({
    name: `StandaloneBehavior${String(index + 1)}`,
    component: '',
    methods: [{ name: 'execute', overloads: [[]] }],
    relations: [],
  })),
];

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'packs standalone behavior-bearing class boxes into compact rows',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/07 00:00', text: 'Add a visual test that standalone class boxes are densely laid out, then pack boxes without relationships tightly while preserving spacing for connected classes.' },
    ],
  },
};

export function registerStandaloneClassDensityCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(STANDALONE_CLASSES);
    const classesRequest: Promise<Response> = page.waitForResponse((response: Response) =>
      new URL(response.url()).pathname.endsWith('/getClasses') && response.status() === 200);
    await page.reload();
    await classesRequest;
    await page.locator('.canvas [data-class-name="StandaloneBehavior8"]').waitFor({ state: 'visible' });

    const standaloneBounds: { top: number; bottom: number }[] = await page.locator('.canvas [data-class-name^="StandaloneBehavior"]').evaluateAll((elements: Element[]) =>
      elements.map((element: Element) => {
        const body: Element = element.querySelector('rect[joint-selector="body"]') as Element;
        const bounds: DOMRect = body.getBoundingClientRect();
        return { top: bounds.top, bottom: bounds.bottom };
      }));
    const top: number = Math.min(...standaloneBounds.map((bounds) => bounds.top));
    const bottom: number = Math.max(...standaloneBounds.map((bounds) => bounds.bottom));
    assert.equal(standaloneBounds.length, STANDALONE_CLASSES.length);
    assert.ok(bottom - top <= 165, `Expected eight standalone behavior boxes to fit in compact rows; their vertical span was ${String(bottom - top)}px.`);
  });
}
