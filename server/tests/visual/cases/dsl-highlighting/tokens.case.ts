import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import { logAndThrow } from "../../logging.js";
import type { HeaderTokenStyle, OwnershipTokenStyle } from "../../support/visual-test-types.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title:
    "highlights class, methods, parameter types, and ownership while editing",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "define a dsl for the textual representation of the class diagrams.\nadd syntax highlighting for class name line (bold+italic+underline), method name + params in ts syntax highlighting, OWNS in italic+underline with arg name and type in ts syntax highlighting style" },
      { when: "2026/11/15 09:35", text: "changes OWNS highlighting - black color, bold, no underline or italics.\nadd italics to argument types" },
      { when: "2026/11/15 09:35", text: "in dsl syntax highlighting - let's swap the italics to be on arg names instead of arg types." },
    ],
  },
};
export function registerDslTokensCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const editor: Locator = page.getByRole("textbox", { name: "Diagram text", });
    await page.evaluate(selectClassDiagramInBrowser);
    await page.waitForFunction(
      () => document.querySelector(".cm-content .cm-line")?.textContent === "ClassDiagram",
    );
    const heading: Locator = editor
      .locator(".cm-line")
      .first()
      .locator(".dsl-class-name");
        const assertionValue1: unknown = await heading.innerText();
assert.equal(assertionValue1, "ClassDiagram");
    const headingStyle: HeaderTokenStyle = await heading.evaluate(readHeadingStyleInBrowser);
        const assertionValue2: unknown = Number(headingStyle.weight) >= 700;
assert.ok(assertionValue2);
    assert.equal(headingStyle.style, "italic");
        const assertionValue3: unknown = headingStyle.decoration.includes("underline");
assert.ok(assertionValue3);
        const assertionValue4: unknown = await editor.locator(".dsl-method-name").first().innerText();
assert.equal(
      assertionValue4,
      "addClass",
    );
        const assertionValue5: unknown = await editor.locator(".dsl-parameter").first().innerText();
assert.equal(
      assertionValue5,
      "name",
    );
        const assertionValue6: unknown = await editor.locator(".dsl-type-keyword").first().innerText();
assert.equal(
      assertionValue6,
      "string",
    );
    const owns: Locator = editor.locator(".dsl-ownership");
        const assertionValue7: unknown = await owns.innerText();
assert.equal(assertionValue7, "OWNS");
    const ownsStyle: OwnershipTokenStyle = await owns.evaluate(readOwnershipStyleInBrowser);
    assert.equal(ownsStyle.style, "normal");
        const assertionValue8: unknown = Number(ownsStyle.weight) >= 700;
assert.ok(assertionValue8);
    assert.equal(ownsStyle.decoration, "none");
    assert.equal(ownsStyle.color, "rgb(0, 0, 0)");
        const assertionValue9: unknown = await editor
        .locator(".dsl-parameter")
        .first()
        .evaluate(
          (element: HTMLElement) => getComputedStyle(element).fontStyle,
        );
assert.equal(
      assertionValue9,
      "italic",
    );
        const assertionValue10: unknown = await editor
        .locator(".dsl-type-keyword")
        .first()
        .evaluate(
          (element: HTMLElement) => getComputedStyle(element).fontStyle,
        );
assert.equal(
      assertionValue10,
      "normal",
    );
        const assertionValue11: unknown = await editor
        .locator(".dsl-type")
        .last()
        .evaluate(
          (element: HTMLElement) => getComputedStyle(element).fontStyle,
        );
assert.equal(
      assertionValue11,
      "normal",
    );
        const assertionValue12: unknown = await editor.locator(".dsl-type").last().innerText();
assert.equal(assertionValue12, "Class");
    const updated: string =
      "Diagram\n  add(\n    value: Map<string, number>\n    )\nOWNS things: Thing[]";
    await editor.fill(updated);
        const assertionValue13: unknown = await editor.locator(".cm-line").first().locator(".dsl-class-name").innerText();
assert.equal(
      assertionValue13,
      "Diagram",
    );
        const assertionValue14: unknown = await editor.locator(".dsl-method-name").innerText();
assert.equal(assertionValue14, "add");
        const assertionValue15: unknown = await editor.locator(".dsl-parameter").first().innerText();
assert.equal(
      assertionValue15,
      "value",
    );
        const assertionValue16: unknown = await editor.locator(".dsl-type").first().innerText();
assert.equal(assertionValue16, "Map");
        const assertionValue17: unknown = await editor.locator(".dsl-type").last().innerText();
assert.equal(assertionValue17, "Thing");
    await page.reload();
    await page.locator(".joint-type-standard-headeredrectangle").waitFor();
  });
}

function selectClassDiagramInBrowser(): void {
  const app: { selectClass: (name: string) => void } | undefined =
    (window as Window & { __app?: { selectClass: (name: string) => void } }).__app;
  if (!app) logAndThrow(new Error("Application command hook is unavailable."));
  app.selectClass("ClassDiagram");
}

function readHeadingStyleInBrowser(element: HTMLElement): HeaderTokenStyle {
  return {
    weight: getComputedStyle(element).fontWeight,
    style: getComputedStyle(element).fontStyle,
    decoration: getComputedStyle(element).textDecorationLine,
  };
}

function readOwnershipStyleInBrowser(element: HTMLElement): OwnershipTokenStyle {
  return {
    style: getComputedStyle(element).fontStyle,
    weight: getComputedStyle(element).fontWeight,
    decoration: getComputedStyle(element).textDecorationLine,
    color: getComputedStyle(element).color,
  };
}
