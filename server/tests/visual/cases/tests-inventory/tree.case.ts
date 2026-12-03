import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "displays persisted tests as a grouped tree without an editor",
  testType: 'playwright',
  prompt: { availability: "available", history: [] },
};

export function registerTestsInventoryTreeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await page.getByRole("tab", { name: "Tests" }).click();
        const assertionValue1: unknown = await page.locator(".editor").count();
assert.equal(assertionValue1, 0);
        const assertionValue2: unknown = await page.locator(".tree-group-label", { hasText: "diagram" }).count();
assert.equal(assertionValue2, 1);
        const assertionValue3: unknown = await page.locator(".tree-group-label", { hasText: "repository" }).count();
assert.equal(assertionValue3, 1);
        const assertionValue4: unknown = await page.locator(".test-case", { hasText: "renders-class" }).count();
assert.equal(assertionValue4, 1);
        const assertionValue5: unknown = await page.locator(".test-case", { hasText: "stores-details" }).count();
assert.equal(assertionValue5, 1);
        const assertionValue6: unknown = await page.locator(".tests-placeholder").count();
assert.equal(assertionValue6, 1);
  });
}

