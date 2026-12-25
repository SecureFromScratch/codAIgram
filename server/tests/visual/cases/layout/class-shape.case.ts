import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page, setVisualClassesFromJson } from '../../test-support.js';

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
    await setVisualClassesFromJson([
      { 
        name: 'Alpha',
        component: '', 
        methods: [], 
        relations: [{ kind: 'REF', name: 'other', target: 'Beta', many: false }], 
      },
      { 
        name: 'Beta',
        component: '', 
        methods: [{ name: 'run', overloads: [{ args: [] }] }], 
        relations: [], 
      },
    ]);
    await page.reload();
    const alpha: Locator = page.locator('[data-class-name="Alpha"]');
    const beta: Locator = page.locator('[data-class-name="Beta"]');
    await alpha.waitFor();
    const alphaUsesPlainRectangleShape: boolean | undefined = (await alpha.getAttribute('class'))?.includes('joint-type-standard-rectangle');
    assert.ok(alphaUsesPlainRectangleShape);
    const betaUsesHeaderedRectangleShape: boolean | undefined = (await beta.getAttribute('class'))?.includes('joint-type-standard-headeredrectangle');
    assert.ok(betaUsesHeaderedRectangleShape);
    await beta.dblclick();
    await page.waitForFunction(() => document.querySelector('.cm-content')?.textContent?.startsWith('Beta'));
    const alphaShapeRemainsPlainRectangle: boolean | undefined = (await alpha.getAttribute('class'))?.includes('joint-type-standard-rectangle');
    assert.ok(alphaShapeRemainsPlainRectangle);
    const betaShapeRemainsHeaderedRectangle: boolean | undefined = (await beta.getAttribute('class'))?.includes('joint-type-standard-headeredrectangle');
    assert.ok(betaShapeRemainsHeaderedRectangle);
  });
}
