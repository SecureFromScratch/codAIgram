import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "displays only the double-clicked class text and its eye badge",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "test: double clicking a class in the visual removes all class texts from the text editor and puts only the double clicked class's text in the text editor + the class gets an eyes-open badge." },
    ],
  },
};
export function registerDoubleClickIsolateCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    await editor.fill(`${text}\n\nClass\n  isPartial: bool`);
    const target: Locator = page.locator(
      '[data-class-name="Class"]',
    );
    await target.dblclick();
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".cm-content .cm-line")]
          .map((line: Element) : string => line.textContent)
          .join("\n") === "Class\n  isPartial: bool",
    );
    const visibleClassEyeBadgeCount: number = await page.locator("[data-eye-badge]").count();
    assert.equal(visibleClassEyeBadgeCount, 1);
    const isolatedClassEyeBadgeCount: number = await target.locator("[data-eye-badge]").count();
    assert.equal(isolatedClassEyeBadgeCount, 1);
    const remainingHeaderedClassCount: number = await page.locator(".joint-type-standard-headeredrectangle").count();
    assert.equal(
      remainingHeaderedClassCount,
      2,
      "hidden source classes remain on the graph",
    );
  });
}
