import assert from 'node:assert/strict';
import type { Response } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const STANDALONE_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  ...Array.from({ length: 8 }, createStandaloneClass),
]);
const EXPECTED_ROW_GAP: number = 48;
const PREVIOUS_ROW_GAP: number = 16;

interface StandaloneClassBounds {
  readonly top: number;
  readonly bottom: number;
}

function createStandaloneClass(_value: unknown, index: number): ClassDetailsT {
  return onlyForTests.vv_ClassDetails.parse({
    name: `StandaloneBehavior${String(index + 1)}`,
    component: '',
    methods: [{ name: 'execute', overloads: [{ args: [] }] }],
    relations: [],
  });
}

function readStandaloneClassBounds(elements: Element[]): StandaloneClassBounds[] {
  const standaloneBounds: StandaloneClassBounds[] = [];
  for (const element of elements) {
    const body: Element = element.querySelector('rect[joint-selector="body"]') as Element;
    const bounds: DOMRect = body.getBoundingClientRect();
    standaloneBounds.push({ top: bounds.top, bottom: bounds.bottom });
  }
  return standaloneBounds;
}

function calculateRowGap(
  rowTop: number,
  index: number,
  standaloneBounds: readonly StandaloneClassBounds[],
  rowTops: readonly number[],
): number {
  const previousRowTop: number = rowTops[index]!;
  const previousRowBounds: StandaloneClassBounds[] = standaloneBounds.filter((bounds: StandaloneClassBounds): boolean => Math.round(bounds.top) === previousRowTop);
  const previousRowBottom: number = Math.max(...previousRowBounds.map((bounds: StandaloneClassBounds): number => bounds.bottom));
  return rowTop - previousRowBottom;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'packs standalone behavior-bearing class boxes into compact rows',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/11 00:00', text: 'Increase the expected vertical separation between standalone classbox rows to three times the previous 16px gap, while retaining compact horizontal packing.' },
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

    const standaloneBounds: StandaloneClassBounds[] = await page.locator('.canvas [data-class-name^="StandaloneBehavior"]').evaluateAll(readStandaloneClassBounds);
    const top: number = Math.min(...standaloneBounds.map((bounds) : number => bounds.top));
    const bottom: number = Math.max(...standaloneBounds.map((bounds) : number => bounds.bottom));
    const rowTops: number[] = Array.from(new Set<number>(standaloneBounds.map((bounds) : number => Math.round(bounds.top)))).sort((left: number, right: number) => left - right);
    const rowGaps: number[] = rowTops.slice(1).map((rowTop: number, index: number): number => calculateRowGap(rowTop, index, standaloneBounds, rowTops));
    const smallestRowGap: number = Math.min(...rowGaps);
    const maximumSpan: number = 165 + Math.max(0, rowTops.length - 1) * (EXPECTED_ROW_GAP - PREVIOUS_ROW_GAP);
    assert.equal(standaloneBounds.length, STANDALONE_CLASSES.length);
    const rowGapFailureMessage: string = `Standalone classbox rows need at least ${EXPECTED_ROW_GAP}px of vertical space; actual row gaps: ${JSON.stringify(rowGaps)}.`;
    assert.ok(smallestRowGap >= EXPECTED_ROW_GAP, rowGapFailureMessage);
    const verticalSpan: number = bottom - top;
    const compactLayoutFailureMessage: string = `Expected standalone behavior boxes to remain compact after the row gap increase; their vertical span was ${String(verticalSpan)}px, maximum ${maximumSpan}px.`;
    assert.ok(verticalSpan <= maximumSpan, compactLayoutFailureMessage);
  });
}
