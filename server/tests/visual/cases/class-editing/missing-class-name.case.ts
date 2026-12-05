import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { resetOwnershipEditor } from "../../support/editor-support.js";
import type { MissingClassNameDecoration } from "../../support/visual-test-types.js";

function extractedServerTestCallback002(element: HTMLElement): MissingClassNameDecoration { return ({
  content: getComputedStyle(element, "::before").content,
  line: getComputedStyle(element, "::before").textDecorationLine,
  style: getComputedStyle(element, "::before").textDecorationStyle,
  color: getComputedStyle(element, "::before").textDecorationColor,
}); }


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "displays a red wavy diagnostic for a missing class name",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "more tests:\n\n- removing a method line removes it from the method area in the classbox.\n- adding a method adds it to the method area.\n- syntax error wavy-red-underline appears for invalid method syntax\n- changing name of method reflects in classbox\n- changing method args - name, type, amount - reflects in tooltip\n- changing class title reflects in classbox\n- wrong indentation produces red-wavy-nuderline\n- missing class name produces red-wavy-underline" },
    ],
  },
};
export function registerMissingClassNameCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    await editor.fill(text.replace(/^ClassDiagram/, ""));
    const missing: Locator =
      editor.locator(".dsl-missing-class");
    await missing.waitFor();
    const style: MissingClassNameDecoration = await missing.evaluate(
      extractedServerTestCallback002,
    );
    const missingClassNameDiagnosticIsVisible: boolean = style.content.includes("Class name required");
    assert.ok(missingClassNameDiagnosticIsVisible);
    const missingClassNameHasUnderline: boolean = style.line.includes("underline");
    assert.ok(missingClassNameHasUnderline);
    assert.equal(style.style, "wavy");
    assert.equal(style.color, "rgb(220, 38, 38)");
    await editor.fill(text);
    const missingClassNameMarkerCount: number = await editor.locator(".dsl-missing-class").count();
    assert.equal(missingClassNameMarkerCount, 0);
  });
}
