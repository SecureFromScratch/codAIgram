import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const PLAIN_CLASS_NAME: string = 'NumberDisclosure';
const MARKED_CLASS_NAME: string = 'PendingBridgeClient';
const CLASS_DETAILS: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: PLAIN_CLASS_NAME,
    component: '',
    methods: [
      {
        name: 'toPublicValueWithAnIntentionallyLongMethodName',
        overloads: [{
          args: [{ arg: '+RET', t: 'string' }, { arg: 'value', t: 'ATypeWithAnIntentionallyLongName' }]
        }],
      },
      {
        name: 'toPublicRepresentationWithAnotherLongMethodName',
        overloads: [{
          args: [{ arg: '+RET', t: 'string' }, {
            arg: 'value',
            t: 'AnotherTypeWithAnIntentionallyLongName'
          }]
        }],
      },
    ],
    relations: [],
  },
  {
    name: MARKED_CLASS_NAME,
    component: '',
    methods: [
      {
        name: 'operation',
        overloads: [{
          args: [{ arg: '+RO', t: 'ATypeWithAnIntentionallyLongName' }]
        }],
      },
      {
        name: 'startedAt',
        overloads: [{
          args: [{ arg: '+RO', t: 'ASecondTypeWithAnIntentionallyLongName' }]
        }],
      },
      {
        name: 'resolve',
        overloads: [{
          args: [{
            arg: '+RW',
            t: 'PendingBridgeClientResultWithAnIntentionallyLongName'
          }]
        }],
      },
      {
        name: 'resolveCallback',
        overloads: [{
          args: [{
            arg: '+RW',
            t: '(...args: string[]) => PendingBridgeClientResultWithAnIntentionallyLongName'
          }]
        }],
      },
    ],
    relations: [],
  },
]);

interface EllipsisPosition {
  readonly className: string;
  readonly rowText: string;
  readonly rightInset: number;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'places each classbox ellipsis close to its right border',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/08 00:00', text: 'Add a visual test for ellipsis placement based on the NumberDisclosure and PendingBridgeClient boxes. Multiple truncated lines, with and without a marker emoji, should each end close to the right border at a consistent position.', },
    ],
  },
};

export function registerEllipsisRightEdgeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASS_DETAILS);
    await page.reload();
    await page.locator(`[data-class-name="${PLAIN_CLASS_NAME}"]`).waitFor();
    await page.locator(`[data-class-name="${MARKED_CLASS_NAME}"]`).waitFor();

    const ellipsisPositions: EllipsisPosition[] = await page.evaluate(readEllipsisPositions);
    const ellipsisPositionsDescription: string = JSON.stringify(ellipsisPositions);
    const plainClassPositions: EllipsisPosition[] = ellipsisPositions.filter((position: EllipsisPosition) : boolean => position.className === PLAIN_CLASS_NAME);
    const plainClassPositionFailureMessage: string = `${PLAIN_CLASS_NAME} should have two ellipsized rows: ${ellipsisPositionsDescription}.`;
    assert.equal(plainClassPositions.length, 2, plainClassPositionFailureMessage);
    const markedClassPositions: EllipsisPosition[] = ellipsisPositions.filter((position: EllipsisPosition) : boolean => position.className === MARKED_CLASS_NAME);
    const markedClassPositionFailureMessage: string = `${MARKED_CLASS_NAME} should have four ellipsized rows: ${ellipsisPositionsDescription}.`;
    assert.equal(markedClassPositions.length, 4, markedClassPositionFailureMessage);

    const rightInsets: number[] = ellipsisPositions.map((position: EllipsisPosition) : number => position.rightInset);
    const everyEllipsisIsNearTheRightBorder: boolean = rightInsets.every((inset: number) : boolean => inset >= 0 && inset <= 5);
    const rightBorderFailureMessage: string = `Ellipses should be within 5 px of their classbox right borders; rows=${ellipsisPositionsDescription}.`;
    assert.ok(everyEllipsisIsNearTheRightBorder, rightBorderFailureMessage);
    const rightInsetsAreConsistent: boolean = Math.max(...rightInsets) - Math.min(...rightInsets) <= 1;
    const consistentPlacementFailureMessage: string = `Ellipsis placement should be consistent across marker counts; rows=${ellipsisPositionsDescription}.`;
    assert.ok(rightInsetsAreConsistent, consistentPlacementFailureMessage);
  });
}

function readEllipsisPositions(): EllipsisPosition[] {
  const positions: EllipsisPosition[] = [];
  for (const classBox of Array.from(document.querySelectorAll('.canvas [data-class-name]'))) {
    const className: string = classBox.getAttribute('data-class-name') ?? '';
    // UNTRUST-ALLOW-NULLISH: A class box without body text has no rendered rows to measure; browser querySelector returns null and the reader skips such incomplete geometry.
    const bodyText: SVGTextContentElement | null = classBox.querySelector('text[joint-selector="bodyText"]');
    // UNTRUST-ALLOW-NULLISH: The test measures ellipsis placement against this rectangle, which may be absent during partial rendering and must be checked before geometry is read.
    const bodyBorder: Element | null = classBox.querySelector('rect[joint-selector="body"]');
    if (!bodyText || !bodyBorder) continue;
    const rightBorder: number = bodyBorder.getBoundingClientRect().right;
    for (const row of Array.from(bodyText.querySelectorAll(':scope > tspan.v-line'))) {
      const rowText: string = row.textContent ?? '';
      const ellipsisIndex: number = rowText.lastIndexOf('\u2026');
      if (ellipsisIndex < 0) continue;
      const textRow: SVGTextContentElement = row as SVGTextContentElement;
      // UNTRUST-ALLOW-NULLISH: SVG text rows can be detached while the page is rendering, and getScreenCTM returns null when their screen coordinates are not yet available.
      const rowTransform: DOMMatrix | null = textRow.getScreenCTM();
      if (!rowTransform) continue;
      const ellipsisBounds: SVGRect = textRow.getExtentOfChar(ellipsisIndex);
      const ellipsisRight: number = new DOMPoint(ellipsisBounds.x + ellipsisBounds.width, ellipsisBounds.y).matrixTransform(rowTransform).x;
      positions.push({ 
        className, 
        rowText, 
        rightInset: rightBorder - ellipsisRight });
    }
  }
  return positions;
}
