import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";

function extractedServerTestCallback003(element: HTMLElement): { style: string; color: string; } { return ({
  style: getComputedStyle(element).textDecorationStyle,
  color: getComputedStyle(element).textDecorationColor,
}); }


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title:
    "reports a hidden existing class conflict until @ restores its saved definition",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "final test: starting a class in the text editor with the name of an existing class is a conflict error (wavy-red-underline), but if that class name is then followed by a @ then the @ is removed and the contents of the appropriate existing class is copied into the editor (the @ signifies we want to edit an existing class)." },
    ],
  },
};
export function registerRestoreExistingClassCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    const existing: string =
      "ExistingClass\n  field: string\n  run(value: number)";
    await editor.fill(`${text}\n\n${existing}`);
    await page.locator('[data-class-name="ClassDiagram"]').dblclick();
    await page.waitForFunction(
      (expected: string) =>
        [...document.querySelectorAll(".cm-content .cm-line")]
          .map((line: Element) : string => line.textContent)
          .join("\n") === expected,
      text,
    );
    await editor.fill(`${text}\n\nExistingClass`);
    const conflict: Locator = editor
      .locator(".dsl-error")
      .filter({ hasText: "ExistingClass" });
    await conflict.first().waitFor();
    const style: { readonly style: string; readonly color: string; } = await conflict.first().evaluate(
      extractedServerTestCallback003,
    );
    assert.equal(style.style, "wavy");
    assert.equal(style.color, "rgb(220, 38, 38)");
    await editor.press("End");
    await page.keyboard.type("@");
    await page.waitForFunction(
      (expected: string) =>
        [...document.querySelectorAll(".cm-content .cm-line")]
          .map((line: Element) : string => line.textContent)
          .join("\n") === expected,
      `${text}\n\n${existing}`,
    );
     const restoredDslErrorCount: number = await editor.locator(".dsl-error").count();
     assert.equal(restoredDslErrorCount, 0);
     const restoredExistingClassBoxCount: number = await page.locator('[data-class-name="ExistingClass"]').count();
    assert.equal(
       restoredExistingClassBoxCount,
      1,
    );
    await editor.fill(
      `${text}\n\n${existing.replace("run(value: number)", "execute(value: number)")}`,
    );
    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-class-name="ExistingClass"]')
          ?.textContent?.includes("execute") === true,
    );
  });
}
