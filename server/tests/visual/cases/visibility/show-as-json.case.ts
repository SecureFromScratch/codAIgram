import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const OWNER_CLASS: string = 'JsonTraceOwner';
const ANCHOR_CLASS: string = 'JsonTraceAnchor';
const CLASS_DETAILS: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: OWNER_CLASS,
    component: '',
    methods: [{
      name: 'title',
      overloads: [{ args: [{ arg: '+RO', t: 'string' }] }]
    }],
    relations: [{ 
      kind: 'REF', 
      name: 'anchor', 
      target: ANCHOR_CLASS, 
      many: false }],
  },
  {
    name: ANCHOR_CLASS,
    component: '',
    state: 'partial',
    methods: [],
    relations: [],
  },
]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'toggles a class tooltip between hidden and visible in-memory JSON',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/08 00:00', text: 'Add a visual test: right-click a classbox, toggle Show as JSON on and off, and verify the checked state and the tooltip JSON match the class model used to render the box.', }],
  },
};

export function registerShowAsJsonCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASS_DETAILS);
    await page.reload();

    const className: Locator = page.locator(`[data-class-name="${OWNER_CLASS}"] text[joint-selector="headerText"]`);
    await className.waitFor();
    const menu: Locator = await openClassContextMenu(className);
    const jsonOption: Locator = menu.getByRole('menuitemcheckbox', { name: 'Show as JSON' });
    const jsonStartsUnchecked: string = await jsonOption.getAttribute('aria-checked') ?? '';
    assert.equal(jsonStartsUnchecked, 'false');

    await jsonOption.click();
    const jsonIsEnabled: string = await jsonOption.getAttribute('aria-checked') ?? '';
    assert.equal(jsonIsEnabled, 'true');

    await className.hover();
    const tooltip: Locator = page.getByRole('tooltip');
    await tooltip.waitFor();
    const modelJson: Locator = tooltip.locator('pre[data-model-json]');
    await modelJson.waitFor();
    const displayedModelJson: string = await modelJson.textContent() ?? '';
    const displayedClass: ClassDetailsT = onlyForTests.vv_ClassDetails.parse(JSON.parse(displayedModelJson));
    assert.deepEqual(displayedClass, CLASS_DETAILS[0]);

    const reopenedMenu: Locator = await openClassContextMenu(className);
    const checkedJsonOption: Locator = reopenedMenu.getByRole('menuitemcheckbox', { name: 'Show as JSON' });
    const jsonIsStillEnabled: string = await checkedJsonOption.getAttribute('aria-checked') ?? '';
    assert.equal(jsonIsStillEnabled, 'true');
    await checkedJsonOption.click();
    const jsonIsDisabled: string = await checkedJsonOption.getAttribute('aria-checked') ?? '';
    assert.equal(jsonIsDisabled, 'false');

    await className.hover();
    const tooltipWithoutJson: Locator = page.getByRole('tooltip');
    await tooltipWithoutJson.waitFor();
    const hiddenModelJsonCount: number = await tooltipWithoutJson.locator('pre[data-model-json]').count();
    assert.equal(hiddenModelJsonCount, 0);
  });
}

async function openClassContextMenu(className: Locator): Promise<Locator> {
  await className.click({ button: 'right' });
  const menu: Locator = page.getByRole('menu', { name: 'Class actions' });
  await menu.waitFor();
  return menu;
}
