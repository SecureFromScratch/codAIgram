import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title:
    "retains in-memory classes after the editor is emptied and reopens them",
  testType: 'playwright',
  prompt: { availability: "available", history: [] },
};
export function registerEmptyEditorCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    await editor.fill("");
    const classEyeBadgeCountWithEmptyEditor: number = await page.locator("[data-eye-badge]").count();
    assert.equal(classEyeBadgeCountWithEmptyEditor, 0);
    const visibleClassBoxCountWithEmptyEditor: number = await page.locator(".joint-type-standard-headeredrectangle").count();
    assert.equal(
      visibleClassBoxCountWithEmptyEditor,
      1,
    );
    await page.locator('[data-class-name="ClassDiagram"]').click();
    await page.waitForFunction(
      (expected: string) =>
        [...document.querySelectorAll(".cm-content .cm-line")]
          .map((line: Element) : string => line.textContent)
          .join("\n") === expected,
      text,
    );
    const classEyeBadgeCountAfterSelectingClass: number = await page.locator("[data-eye-badge]").count();
    assert.equal(classEyeBadgeCountAfterSelectingClass, 1);
  });
}
