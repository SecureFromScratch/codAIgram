import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title:
    "leaves an empty editor and keeps the graph when the last displayed class is hidden",
  testType: 'playwright',
  prompt: { availability: "available", history: [] },
};
export function registerHideLastClassCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    await page.locator('[data-class-name="ClassDiagram"]').click();
    await page.waitForFunction(
      () => document.querySelectorAll("[data-eye-badge]").length === 0,
    );
    const editorTextAfterHidingLastClass: string = (await editor.locator(".cm-line").allTextContents()).join("\n");
    assert.equal(
      editorTextAfterHidingLastClass,
      "",
    );
    const classBoxCountAfterHidingLastClass: number = await page.locator(".joint-type-standard-headeredrectangle").count();
    assert.equal(
      classBoxCountAfterHidingLastClass,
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
  });
}
