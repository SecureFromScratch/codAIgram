import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditorDecorationStyle } from "../../support/visual-test-types.js";
import { logAndThrow } from "../../logging.js";
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";

function extractedServerTestCallback007(element: HTMLElement): { line: string; style: string; color: string; } { return ({
  line: getComputedStyle(element).textDecorationLine,
  style: getComputedStyle(element).textDecorationStyle,
  color: getComputedStyle(element).textDecorationColor,
}); }



export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "marks incomplete generic property types as DSL syntax errors",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/18 09:35", text: "add test: changing a field like description: Readonly<ValueDescription> to description: <ValueDescription> is a syntax error (cannot have angular brackets without preceding identifer). Another test: partial angular brackets (<Something or Something>) is a syntax error", },
    ],
  },
};

export function registerGenericPropertyTypeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    const validSource: string = `${text}\n\nGenericHolder\n  description: Readonly<ValueDescription>`;
    const invalidPropertyTypes: readonly string[] = [
      "<ValueDescription>",
      "<Something",
      "Something>",
    ];

    for (let index: number = 0; index < invalidPropertyTypes.length; index += 1) {
      const invalidType: string = invalidPropertyTypes[index] ?? logAndThrow(new Error("Missing invalid property type fixture."));
      const invalidSource: string = validSource.replace(
        "Readonly<ValueDescription>",
        invalidType,
      );
      await editor.fill(invalidSource);

      const invalidField: string = `description: ${invalidType}`;
      const diagnostic: Locator = editor
        .locator(".dsl-error")
        .filter({ hasText: invalidField });
      await diagnostic.waitFor();
      const decoration: EditorDecorationStyle = await diagnostic.evaluate(extractedServerTestCallback007);
      const invalidPropertyTypeHasUnderline: boolean = decoration.line.includes("underline");
      assert.ok(invalidPropertyTypeHasUnderline);
      assert.equal(decoration.style, "wavy");
      assert.equal(decoration.color, "rgb(220, 38, 38)");
    }
  });
}
