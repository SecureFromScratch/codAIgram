import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import type { EditorDecorationStyle } from "../../support/visual-test-types.js";
import {
  resetOwnershipEditor,
  waitForLinkLabels,
} from "../../support/editor-support.js";

function extractedServerTestCallback013(element: HTMLElement): { line: string; style: string; color: string; } { return ({
  line: getComputedStyle(element).textDecorationLine,
  style: getComputedStyle(element).textDecorationStyle,
  color: getComputedStyle(element).textDecorationColor,
}); }


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title:
    "removes an invalid ownership link, marks its declaration, and recovers when retyped",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "let's start updating dynamically from text to graph.\nadd a test - if OWNS keyword is removed/mangled - the line connecting to Class classbox is removed, classes:Class[] should be wavy-red-underlines to show syntax error." },
      { when: "2026/11/15 09:35", text: "let's start updating dynamically from text to graph.\nadd a test - if OWNS keyword is removed/mangled - the line connecting to Class classbox is removed, classes:Class[] should be wavy-red-underlines to show syntax error.\nIf the OWNS keyword is retyped correctly - the line returns." },
    ],
  },
};
export function registerInvalidOwnershipCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    {
      const invalidRelationshipLines: readonly string[] = [
        "classes: Class[]",
        "OWX classes: Class[]",
      ];
      for (
        let __invalidIndex: number = 0;
        __invalidIndex < invalidRelationshipLines.length;
        __invalidIndex += 1
      ) {
        const invalidRelationship: string = invalidRelationshipLines[__invalidIndex]!;
        await editor.fill(text.replace("OWNS classes: Class[]", invalidRelationship));
        await page.waitForFunction(
          () => document.querySelectorAll(".joint-link").length === 0,
        );
        const error: Locator =
          editor.locator(".dsl-error");
        await error.first().waitFor();
        const ownershipTextAppearsInSyntaxError: unknown = (await error.allTextContents()).join("").includes("classes: Class[]");
        assert.ok(
          ownershipTextAppearsInSyntaxError,
        );
        const style: EditorDecorationStyle = await error.first().evaluate(
          extractedServerTestCallback013,
        );
        const invalidOwnershipLineIsUnderlined: unknown = style.line.includes("underline");
        assert.ok(invalidOwnershipLineIsUnderlined);
        assert.equal(style.style, "wavy");
        assert.equal(style.color, "rgb(220, 38, 38)");
        await editor.fill(text);
        await waitForLinkLabels(["classes", "*"]);
        const syntaxErrorCountAfterRestoringOwnership: unknown = await editor.locator(".dsl-error").count();
        assert.equal(syntaxErrorCountAfterRestoringOwnership, 0);
      }
    }
  });
}
