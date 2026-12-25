import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { MODULE_CLASS_NAME, readClassboxWidth, renderModuleAndRegularTypeClassboxes, TYPE_CLASS_NAME } from './module-classbox-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'makes module classboxes twice as wide as regular type classboxes',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/25 00:00', text: 'Test that a module classbox is twice the width of a normal type classbox.' }],
  },
};

export function registerModuleClassboxWidthCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await renderModuleAndRegularTypeClassboxes();
    const moduleClassboxWidth: number = await readClassboxWidth(MODULE_CLASS_NAME);
    const regularTypeClassboxWidth: number = await readClassboxWidth(TYPE_CLASS_NAME);
    const expectedModuleClassboxWidth: number = regularTypeClassboxWidth * 2;
    const failureMessage: string = `Module width should be twice the regular type width; got module=${moduleClassboxWidth}px, type=${regularTypeClassboxWidth}px.`;
    assert.equal(moduleClassboxWidth, expectedModuleClassboxWidth, failureMessage);
  });
}
