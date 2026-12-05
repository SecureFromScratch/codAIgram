import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";

function extractedServerTestCallback042(): boolean { return [
  ...document.querySelectorAll(".joint-type-standard-headeredrectangle"),
].some((item: Element) : unknown =>
        (item.textContent ?? "").includes("isComplete"),
); }


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "preserves hidden class definitions while editing a displayed class",
  testType: 'playwright',
  prompt: { availability: "available", history: [] },
};
export function registerPreserveHiddenDefinitionsCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    await editor.fill(`${text}\n\nClass\n  isPartial: bool`);
    await page.locator('[data-class-name="Class"]').dblclick();
    await page.waitForFunction(
      () =>
        document
          .querySelector(".cm-content")
          ?.textContent?.includes("isPartial") === true,
    );
    await editor.fill("Class\n  isComplete: bool");
    await page.waitForFunction(extractedServerTestCallback042,
    );
    const hidden: Locator = page.locator(
      '[data-class-name="ClassDiagram"]',
    );
    const hiddenClassBoxCount: number = await hidden.count();
    assert.equal(hiddenClassBoxCount, 1);
    await hidden.click();
    await page.waitForFunction(
      () =>
        document
          .querySelector(".cm-content")
          ?.textContent?.includes("addPartialClass") === true,
    );
    const editorTextAfterUpdatingVisibleClass: boolean = (await editor.locator(".cm-line").allTextContents())
      .join("\n")
        .includes("isComplete: bool");
    assert.ok(
      editorTextAfterUpdatingVisibleClass,
    );
  });
}
