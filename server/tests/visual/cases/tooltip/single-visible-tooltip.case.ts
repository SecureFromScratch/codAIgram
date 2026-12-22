import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const CLASS_NAME: string = 'TooltipExclusivity';

const CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([{
  name: CLASS_NAME,
  component: '',
  methods: [{
    name: 'run',
    overloads: [{ args: [{ arg: 'input', t: 'string' }] }]
  }],
  relations: [],
  sourceFile: 'src/tooltip-exclusivity.ts',
  modifiedAt: '2026-12-07T10:00:00.000Z',
}]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'displays at most one tooltip at a time',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/07 00:00', text: 'Add a client visual test that at most one tooltip is displayed at any time.' }],
  },
};

export function registerSingleVisibleTooltipCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASSES);
    await page.reload();
    const className: Locator = page.locator(`[data-class-name="${CLASS_NAME}"] text[joint-selector="headerText"]`);
    await className.hover();
    const classTooltip: Locator = page.locator('.method-tooltip:visible');
    await classTooltip.waitFor();
    const classTooltipCount: number = await page.locator('.method-tooltip:visible').count();
    assert.equal(classTooltipCount, 1);

    const method: Locator = page.locator(`[data-class-name="${CLASS_NAME}"] [data-method-tooltip^="run("]`);
    await method.hover();
    await page.getByRole('tooltip').filter({ hasText: 'input: string' }).waitFor();
    const tooltipCountAfterMovingToMethod: number = await page.locator('.method-tooltip:visible').count();
    assert.equal(tooltipCountAfterMovingToMethod, 1, 'switching from class details to a member must replace the current tooltip');
  });
}
