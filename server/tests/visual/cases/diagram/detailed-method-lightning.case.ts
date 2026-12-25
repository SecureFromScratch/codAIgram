import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import {
  MODULE_CLASS_NAME,
  readClassboxMemberRows,
  regularTypeWithDetailedMethodClassDetails,
  renderClassDetailsAsClassbox,
  renderModuleAndRegularTypeClassboxes,
  TYPE_CLASS_NAME,
} from './module-classbox-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'prefixes detailed method names with lightning in classboxes',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/25 00:00', text: 'Test that detailed method names with parentheses have a lightning prefix in every classbox type.' }],
  },
};

export function registerDetailedMethodLightningCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const detailedMethodLightningPattern: RegExp = /^\u{26A1}.*performAction\(\)/mu;

    await renderModuleAndRegularTypeClassboxes();
    const moduleMethodRows: string = await readClassboxMemberRows(MODULE_CLASS_NAME);
    const moduleMethodHasLightningPrefix: boolean = detailedMethodLightningPattern.test(moduleMethodRows);
    const moduleMethodFailureMessage: string = `Module method rows should prefix detailed names with lightning; got ${moduleMethodRows}.`;
    assert.ok(moduleMethodHasLightningPrefix, moduleMethodFailureMessage);

    await renderClassDetailsAsClassbox(regularTypeWithDetailedMethodClassDetails());
    const regularTypeMethodRows: string = await readClassboxMemberRows(TYPE_CLASS_NAME);
    const regularTypeMethodHasLightningPrefix: boolean = detailedMethodLightningPattern.test(regularTypeMethodRows);
    const regularTypeMethodFailureMessage: string = `Regular type method rows should prefix detailed names with lightning; got ${regularTypeMethodRows}.`;
    assert.ok(regularTypeMethodHasLightningPrefix, regularTypeMethodFailureMessage);
  });
}
