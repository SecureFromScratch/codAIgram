import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { classboxLocator, MODULE_CLASS_NAME, renderModuleAndRegularTypeClassboxes } from './module-classbox-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'prefixes module classbox names with the boxed-present emoji',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/25 00:00', text: 'Test the boxed-present prefix on module classbox names.' }],
  },
};

export function registerModuleClassboxGiftCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await renderModuleAndRegularTypeClassboxes();
    const moduleBox: Locator = classboxLocator(MODULE_CLASS_NAME);
    await moduleBox.waitFor();
    const moduleHeader: string = await moduleBox.locator('text[joint-selector="headerText"], text[joint-selector="label"]').textContent() ?? '';
    const hasGiftPrefix: boolean = moduleHeader.startsWith('\u{1F381}');
    const failureMessage: string = `Module header should start with the boxed-present emoji; got ${moduleHeader}.`;
    assert.ok(hasGiftPrefix, failureMessage);
  });
}
