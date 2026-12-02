import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { test } from "node:test";
import { resetOwnershipEditor } from "../../support/editor-support.js";
import { waitForMethodNames } from "../../support/method-support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "removes a deleted method from the class box",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "more tests:\n\n- removing a method line removes it from the method area in the classbox." },
    ],
  },
};
export function registerRemoveMethodCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    await editor.fill(text.replace("  addPartialClass(name: string)\n", ""));
    await waitForMethodNames("ClassDiagram", ["addClass()", "connectClasses()", "recalcLayout()"]);
  });
}
