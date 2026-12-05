import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditorDecorationStyle } from "../../support/visual-test-types.js";
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";

function extractedServerTestCallback009(element: HTMLElement): { line: string; style: string; color: string; } { return ({
  line: getComputedStyle(element).textDecorationLine,
  style: getComputedStyle(element).textDecorationStyle,
  color: getComputedStyle(element).textDecorationColor,
}); }



export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "marks a property after a relationship as a DSL syntax error",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/17 00:00", text: "add a test: text editor shows a dsl syntax error if a property is after the relationships (within the same class == before the separaiting empty line)", },
    ],
  },
};

export function registerPropertyAfterRelationshipCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    const invalidProperty: string = "misplaced: string";
    const source: string = text.replace(
      "OWNS classes: Class[]",
      `OWNS classes: Class[]\n  ${invalidProperty}`,
    );

    await editor.fill(source);

    const diagnostic: Locator = editor
      .locator(".dsl-error")
      .filter({ hasText: invalidProperty });
    await diagnostic.waitFor();
    const style: EditorDecorationStyle = await diagnostic.evaluate(extractedServerTestCallback009);
    const syntaxErrorHasUnderline: boolean = style.line.includes("underline");
    assert.ok(syntaxErrorHasUnderline);
    assert.equal(style.style, "wavy");
    assert.equal(style.color, "rgb(220, 38, 38)");
    const propertyOrderingDiagnostic: string | null = await diagnostic.getAttribute("title");
    assert.equal(
      propertyOrderingDiagnostic,
      "Properties and methods must precede relationships.",
    );
    const relationshipPosition: number = source.indexOf("OWNS classes: Class[]");
    const propertyPosition: number = source.indexOf(invalidProperty);
    const propertyFollowsRelationshipInSource: boolean = relationshipPosition >= 0 && propertyPosition > relationshipPosition;
    assert.ok(propertyFollowsRelationshipInSource);
    const propertySharesClassBlockWithRelationship: boolean = !source.slice(relationshipPosition, propertyPosition).includes("\n\n");
    assert.ok(propertySharesClassBlockWithRelationship);
  });
}
