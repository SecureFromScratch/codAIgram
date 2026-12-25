import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import {
  MODULE_CLASS_NAME,
  moduleClassDetailsWithLongMethod,
  readModuleEllipsisRightInset,
  renderClassDetailsAsClassbox,
} from './module-classbox-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'places module classbox ellipses near the right border',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/25 00:00', text: 'Test that an ellipsized module member row ends close to its classbox right border.' }],
  },
};

export function registerModuleClassboxEllipsisCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await renderClassDetailsAsClassbox(moduleClassDetailsWithLongMethod());
    const ellipsisRightInset: number = await readModuleEllipsisRightInset(MODULE_CLASS_NAME);
    const ellipsisIsNearRightBorder: boolean = ellipsisRightInset >= 0 && ellipsisRightInset <= 5;
    const failureMessage: string = `The module ellipsis should be within 5 px of the classbox right border; actual inset=${ellipsisRightInset}px.`;
    assert.ok(ellipsisIsNearRightBorder, failureMessage);
  });
}
