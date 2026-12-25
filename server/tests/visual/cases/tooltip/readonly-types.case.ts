import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page, setVisualClassesFromJson } from '../../test-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'omits readonly modifiers from displayed field and argument types',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/15 23:42', text: 'add visual test - Readonly<>, readonly type modifiers are stripped when display in attribute\'s type or method overload argument.' },
    ],
  },
};

export function registerReadonlyTypesCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClassesFromJson([{
      name: 'Example',
      component: '',
      methods: [
          {
            name: 'first',
            overloads: [{ args: [{ arg: '+RO', t: 'Readonly<Widget>' }] }]
        },
          {
            name: 'second',
            overloads: [{ args: [{ arg: '+RO', t: 'readonly string[]' }] }]
        },
          {
            name: 'run',
            overloads: [{
              args: [{ arg: 'widget', t: 'Readonly<Widget>' }, { arg: 'names', t: 'readonly string[]' }]
            }]
        },
        ],
      relations: [],

    }]);
    await page.reload();
    const box: Locator = page.locator('[data-class-name="Example"]');
    await box.waitFor();
    const text: string = await box.locator('text[joint-selector="bodyText"]').textContent() ?? '';
    const memberTooltipShowsFirstArgumentType: boolean = text.includes('first: Widget');
    assert.ok(memberTooltipShowsFirstArgumentType);
    const memberTooltipShowsSecondArgumentType: boolean = text.includes('second: string[]');
    assert.ok(memberTooltipShowsSecondArgumentType);
    const memberTooltipOmitsReadonlyWrapper: boolean = !text.includes('Readonly');
    assert.ok(memberTooltipOmitsReadonlyWrapper, text);
    const memberTooltipOmitsReadonlyModifier: boolean = !text.includes('readonly');
    assert.ok(memberTooltipOmitsReadonlyModifier);
    await box.locator('[data-method-tooltip^="run("]').hover();
    const tooltip: string = await page.getByRole('tooltip').innerText();
    const methodTooltipShowsWidgetType: boolean = tooltip.includes('Widget');
    assert.ok(methodTooltipShowsWidgetType);
    const methodTooltipShowsStringArrayType: boolean = tooltip.includes('string[]');
    assert.ok(methodTooltipShowsStringArrayType);
    const methodTooltipOmitsReadonlyWrapper: boolean = !tooltip.includes('Readonly');
    assert.ok(methodTooltipOmitsReadonlyWrapper);
    const methodTooltipOmitsReadonlyModifier: boolean = !tooltip.includes('readonly');
    assert.ok(methodTooltipOmitsReadonlyModifier);
  });
}
