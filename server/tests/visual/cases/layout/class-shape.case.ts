import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page, setVisualClasses } from '../../test-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'class shape follows its members when the selected class changes',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/16 00:00', text: 'well, drawing should not be dependednt on order or selectivity of a class - its shape depends on its content' },
    ],
  },
};

export function registerClassShapeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses([
      { 
        name: 'Alpha', 
        methods: [], 
        relations: [{ kind: 'REF', name: 'other', target: 'Beta', many: false }], 
      },
      { 
        name: 'Beta', 
        methods: [{ name: 'run', overloads: [[]] }], 
        relations: [], 
      },
    ]);
    await page.reload();
    const alpha: Locator = page.locator('[data-class-name="Alpha"]');
    const beta: Locator = page.locator('[data-class-name="Beta"]');
    await alpha.waitFor();
        const assertionValue1: unknown = (await alpha.getAttribute('class'))?.includes('joint-type-standard-rectangle');
assert.ok(assertionValue1);
        const assertionValue2: unknown = (await beta.getAttribute('class'))?.includes('joint-type-standard-headeredrectangle');
assert.ok(assertionValue2);
    await beta.dblclick();
    await page.waitForFunction(() => document.querySelector('.cm-content')?.textContent?.startsWith('Beta'));
        const assertionValue3: unknown = (await alpha.getAttribute('class'))?.includes('joint-type-standard-rectangle');
assert.ok(assertionValue3);
        const assertionValue4: unknown = (await beta.getAttribute('class'))?.includes('joint-type-standard-headeredrectangle');
assert.ok(assertionValue4);
  });
}
