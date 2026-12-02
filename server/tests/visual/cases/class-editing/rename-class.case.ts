import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { test } from "node:test";
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "updates the class box when its title changes",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "more tests:\n\n- removing a method line removes it from the method area in the classbox.\n- adding a method adds it to the method area.\n- syntax error wavy-red-underline appears for invalid method syntax\n- changing name of method reflects in classbox\n- changing method args - name, type, amount - reflects in tooltip\n- changing class title reflects in classbox" },
    ],
  },
};
export function registerRenameClassCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    await editor.fill(text.replace(/^ClassDiagram/, "NewDiagram"));
    await page.waitForFunction(
      () =>
        Boolean(document.querySelector('[data-class-name="NewDiagram"]')),
    );
  });
}
