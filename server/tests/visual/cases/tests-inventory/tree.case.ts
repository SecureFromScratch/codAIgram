import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "displays persisted tests as a grouped tree without an editor",
  testType: 'playwright',
  prompt: { availability: "available", history: [] },
};

export function registerTestsInventoryTreeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await page.getByRole("tab", { name: "Tests" }).click();
    await assertLoadedPageHasNoScrollbars(page, 'Tests');
    const editorIsHiddenOnTestsPage: number = await page.locator(".editor").count();
    assert.equal(editorIsHiddenOnTestsPage, 0);
    const diagramGroupHeadingCount: number = await page.locator(".tree-group-label", { hasText: "diagram" }).count();
    assert.equal(diagramGroupHeadingCount, 1);
    const repositoryGroupHeadingCount: number = await page.locator(".tree-group-label", { hasText: "repository" }).count();
    assert.equal(repositoryGroupHeadingCount, 1);
    const classRenderTestEntryCount: number = await page.locator(".test-case", { hasText: "renders-class" }).count();
    assert.equal(classRenderTestEntryCount, 1);
    const classDetailsTestEntryCount: number = await page.locator(".test-case", { hasText: "stores-details" }).count();
    assert.equal(classDetailsTestEntryCount, 1);
    const testsPagePlaceholderCount: number = await page.locator(".tests-placeholder").count();
    assert.equal(testsPagePlaceholderCount, 1);
  });
}

