import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";
export const TEST_CASE_METADATA: {
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  title: string;
  prompt: {
    availability: string;
    [archivedField: string]: unknown;
    history: { when: string; text: string; }[];
  };
} = {
  title:
    "retains in-memory classes after the editor is emptied and reopens them",
  testType: 'playwright',
  prompt: {
    availability: "available",
    old: "Changing the editor does not erase the in-memory representation; an empty editor keeps the graph and lets classes reopen.",
  
    history: [],
  },
};
export function registerEmptyEditorCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    await editor.fill("");
    assert.equal(await page.locator("[data-eye-badge]").count(), 0);
    assert.equal(
      await page.locator(".joint-type-standard-headeredrectangle").count(),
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
    assert.equal(await page.locator("[data-eye-badge]").count(), 1);
  });
}
