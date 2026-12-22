import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import {
  assertTooltipRemoved,
  assertTooltipShown,
  movePointerToAreaWithoutAnyClassboxes,
  movePointerToAnywhereOnTooltip,
  movePointerToClassboxNameHeader,
} from '../../support/tooltip-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const CLASS_NAME: string = 'TooltipPointerBoundary';

const CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: CLASS_NAME,
    component: '',
    methods: [],
    relations: [],
    sourceFile: 'src/tooltip-pointer-boundary.ts',
    modifiedAt: '2026-12-08T10:00:00.000Z',
  },
]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps a class tooltip open over its trigger or tooltip area and closes it outside both',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/08 00:00', text: 'Add a visual test: a class tooltip remains open while the pointer is over either the class-name area that triggered it or the tooltip itself; leaving their combined area closes the tooltip.' },
    ],
  },
};

export function registerTooltipPointerBoundaryCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASSES);
    await page.reload();
    await movePointerToClassboxNameHeader(CLASS_NAME);
    await assertTooltipShown();
    await movePointerToAnywhereOnTooltip();
    await assertTooltipShown();
    await movePointerToClassboxNameHeader(CLASS_NAME);
    await assertTooltipShown();
    await movePointerToAreaWithoutAnyClassboxes();
    await assertTooltipRemoved();
  });
}
