import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const CLASS_NAME: string = 'PointerAnchoredTooltip';

const CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([{
  name: CLASS_NAME,
  component: '',
  methods: [],
  relations: [],
  sourceFile: 'src/pointer-anchored-tooltip.ts',
  modifiedAt: '2026-12-07T10:00:00.000Z',
}]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows the class-name tooltip beside the mouse pointer',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/07 00:00', text: 'Add a visual test that the classbox-name tooltip appears immediately below or above the mouse pointer rather than far away at the top of the graph.' }],
  },
};

export function registerClassNameTooltipNearPointerCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASSES);
    await page.reload();
    const className: Locator = page.locator(`[data-class-name="${CLASS_NAME}"] text[joint-selector="headerText"], [data-class-name="${CLASS_NAME}"] text[joint-selector="label"]`);
    await className.hover();
    const tooltip: Locator = page.getByRole('tooltip');
    await tooltip.waitFor();
    // UNTRUST-ALLOW-NULLISH: Playwright boundingBox returns null when the locator detaches or becomes hidden, and the following assertion makes that missing geometry fail this visual check clearly.
    const classNameBounds: { x: number; y: number; width: number; height: number } | null = await className.boundingBox();
    // UNTRUST-ALLOW-NULLISH: The tooltip may detach between its visibility wait and measurement, so preserve Playwright's missing-bounds result for the explicit assertion below.
    const tooltipBounds: { x: number; y: number; width: number; height: number } | null = await tooltip.boundingBox();
    assert.ok(classNameBounds, 'the hovered class name has visible bounds');
    assert.ok(tooltipBounds, 'the class tooltip has visible bounds');
    const pointerX: number = classNameBounds.x + classNameBounds.width / 2;
    const pointerY: number = classNameBounds.y + classNameBounds.height / 2;
    const tooltipAbovePointer: boolean = tooltipBounds.y + tooltipBounds.height <= pointerY
      && pointerY - tooltipBounds.y - tooltipBounds.height <= 30;
    const tooltipBelowPointer: boolean = tooltipBounds.y >= pointerY
      && tooltipBounds.y - pointerY <= 30;
    const tooltipIsBesidePointer: boolean = pointerX >= tooltipBounds.x - 12 && pointerX <= tooltipBounds.x + tooltipBounds.width + 12;
    const tooltipIsWithinVerticalPointerRange: boolean = tooltipAbovePointer || tooltipBelowPointer;
    const verticalPositionFailureMessage: string = `tooltip should be within 30px above or below the pointer (pointerY=${pointerY}, tooltipY=${tooltipBounds.y}, tooltipBottom=${tooltipBounds.y + tooltipBounds.height})`;
    assert.ok(tooltipIsWithinVerticalPointerRange, verticalPositionFailureMessage);
    const horizontalPositionFailureMessage: string = `tooltip should sit beside the pointer horizontally (pointerX=${pointerX}, tooltipLeft=${tooltipBounds.x}, tooltipRight=${tooltipBounds.x + tooltipBounds.width})`;
    assert.ok(tooltipIsBesidePointer, horizontalPositionFailureMessage);
  });
}
