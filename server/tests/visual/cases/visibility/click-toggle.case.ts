import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "toggles a graph class markup and eye badge when clicked",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "add a test - clicking on a class in the graph gives it the open eye badge and shoes its markup in the text area if it is not already shown. if it is already shown it removed it from the text area AND removes the badge." },
    ],
  },
};
export function registerClickToggleCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    const target: Locator = page.locator(
      '[data-class-name="Class"]',
    );
    const initialEyeBadgeCount: number = await target.locator("[data-eye-badge]").count();
    assert.equal(initialEyeBadgeCount, 0);
    await target.click();
    await page.waitForFunction(
      () => document.querySelectorAll("[data-eye-badge]").length === 2,
    );
    const editorTextAfterShowingClass: string = (await editor.locator(".cm-line").allTextContents()).join("\n");
    const expectedEditorTextAfterShowingClass: string = `${text}\n\nClass`;
    assert.equal(
      editorTextAfterShowingClass,
      expectedEditorTextAfterShowingClass,
    );
    await page.locator('[data-class-name="Class"]').click();
    await page.waitForFunction(
      () => document.querySelectorAll("[data-eye-badge]").length === 1,
    );
    const editorTextAfterHidingClass: string = (await editor.locator(".cm-line").allTextContents()).join("\n");
    assert.equal(
      editorTextAfterHidingClass,
      text,
    );
  });
}
