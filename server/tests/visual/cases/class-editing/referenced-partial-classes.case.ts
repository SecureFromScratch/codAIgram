import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "allows new and referenced partial classes to be defined and edited",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "test: in the editor - if the name of a new class is written - it is ok (no error). if the name of a partial class mentioned by another class in the editor (either as a property type, method arg or references, such as OWNS) - it is ok, and changing it (i.e. by adding methods) changes that class." },
    ],
  },
};
export function registerReferencedPartialClassesCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    const references: string = `${text.replace(
      "OWNS classes: Class[]",
      "  property: PropertyType\n  use(value: ArgumentType)\nOWNS classes: Class[]",
    )}\nOWNS owned: OwnedType[]`;
    {
      const referencedOrFreshClassNames: readonly string[] = [
        "FreshClass",
        "PropertyType",
        "ArgumentType",
        "OwnedType",
      ];
      for (
        let __nameIndex: number = 0;
        __nameIndex < referencedOrFreshClassNames.length;
        __nameIndex += 1
      ) {
        const className: string = referencedOrFreshClassNames[__nameIndex]!;
        const source: string = `${references}\n\n${className}`;
        await editor.fill(source);
        const classDeclarationErrorCount: unknown = await editor.locator(".dsl-error").count();
        const classDeclarationSuccessMessage: string = `${className} can be declared`;
        assert.equal(
          classDeclarationErrorCount,
          0,
          classDeclarationSuccessMessage,
        );
        await editor.fill(`${source}\n  added()`);
        await page.waitForFunction(
          (className: string) =>
            document
              .querySelector(`[data-class-name="${className}"]`)
              ?.textContent?.includes("added") === true,
          className,
        );
        const errorsAfterAddingMethod: unknown = await editor.locator(".dsl-error").count();
        assert.equal(errorsAfterAddingMethod, 0);
      }
    }
  });
}
