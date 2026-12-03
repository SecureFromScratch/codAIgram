import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page, setVisualClasses } from '../../test-support.js';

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
    await setVisualClasses([{
      name: 'Example',
      methods: [
        { 
          name: 'first', 
          overloads: [[{ arg: '+RO', t: 'Readonly<Widget>' }]] 
        },
        { 
          name: 'second', 
          overloads: [[{ arg: '+RO', t: 'readonly string[]' }]] 
        },
        { 
          name: 'run', 
          overloads: [[{ arg: 'widget', t: 'Readonly<Widget>' }, { arg: 'names', t: 'readonly string[]' }]] 
        },
      ],
      relations: [],
      
    }]);
    await page.reload();
    const box: Locator = page.locator('[data-class-name="Example"]');
    await box.waitFor();
    const text: string = await box.locator('text[joint-selector="bodyText"]').textContent() ?? '';
        const assertionValue1: unknown = text.includes('first: Widget');
assert.ok(assertionValue1);
        const assertionValue2: unknown = text.includes('second: string[]');
assert.ok(assertionValue2);
        const assertionValue3: unknown = !text.includes('Readonly');
assert.ok(assertionValue3, text);
        const assertionValue4: unknown = !text.includes('readonly');
assert.ok(assertionValue4);
    await box.locator('[data-method-tooltip^="run("]').hover();
    const tooltip: string = await page.getByRole('tooltip').innerText();
        const assertionValue5: unknown = tooltip.includes('Widget');
assert.ok(assertionValue5);
        const assertionValue6: unknown = tooltip.includes('string[]');
assert.ok(assertionValue6);
        const assertionValue7: unknown = !tooltip.includes('Readonly');
assert.ok(assertionValue7);
        const assertionValue8: unknown = !tooltip.includes('readonly');
assert.ok(assertionValue8);
  });
}
