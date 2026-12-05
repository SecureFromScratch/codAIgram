import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from "node:assert/strict";
import { test } from "node:test";
import { resetOwnershipEditor } from "../../support/editor-support.js";
import {
  assertRedWavyError,
  waitForMethodNames,
} from "../../support/method-support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "marks invalid method syntax and retains the last valid graph",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "more tests:\n\n- removing a method line removes it from the method area in the classbox.\n- adding a method adds it to the method area.\n- syntax error wavy-red-underline appears for invalid method syntax" },
    ],
  },
};
export function registerInvalidMethodCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    await editor.fill(
      text.replace(
        "addClass(name: string, publicMethods: string[])",
        "addClass(name string)",
      ),
    );
    await assertRedWavyError(editor, "addClass(name string)");
    await waitForMethodNames("ClassDiagram", [
      "addClass()",
      "addPartialClass()",
      "connectClasses()",
      "recalcLayout()",
    ]);
    await editor.fill(text);
    const initialDslErrorCount: number = await editor.locator(".dsl-error").count();
    assert.equal(initialDslErrorCount, 0);
  });
}
