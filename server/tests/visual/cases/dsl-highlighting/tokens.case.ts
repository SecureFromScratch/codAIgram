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
    const initialClassHeadingText: unknown = await heading.innerText();
    assert.equal(initialClassHeadingText, "ClassDiagram");
    const headingStyle: HeaderTokenStyle = await heading.evaluate(readHeadingStyleInBrowser);
    const classHeadingIsBold: unknown = Number(headingStyle.weight) >= 700;
    assert.ok(classHeadingIsBold);
    assert.equal(headingStyle.style, "italic");
    const classHeadingIsUnderlined: unknown = headingStyle.decoration.includes("underline");
    assert.ok(classHeadingIsUnderlined);
    const initialMethodName: unknown = await editor.locator(".dsl-method-name").first().innerText();
    assert.equal(
      initialMethodName,
      "addClass",
    );
    const initialParameterName: unknown = await editor.locator(".dsl-parameter").first().innerText();
    assert.equal(
      initialParameterName,
      "name",
    );
    const initialBuiltinTypeText: unknown = await editor.locator(".dsl-type-keyword").first().innerText();
    assert.equal(
      initialBuiltinTypeText,
      "string",
    );
    const owns: Locator = editor.locator(".dsl-ownership");
    const ownershipKeywordText: unknown = await owns.innerText();
    assert.equal(ownershipKeywordText, "OWNS");
    const ownsStyle: OwnershipTokenStyle = await owns.evaluate(readOwnershipStyleInBrowser);
    assert.equal(ownsStyle.style, "normal");
    const ownershipKeywordIsBold: unknown = Number(ownsStyle.weight) >= 700;
    assert.ok(ownershipKeywordIsBold);
    assert.equal(ownsStyle.decoration, "none");
    assert.equal(ownsStyle.color, "rgb(0, 0, 0)");
    const parameterFontStyle: unknown = await editor
      .locator(".dsl-parameter")
        .first()
        .evaluate(
      (element: HTMLElement) => getComputedStyle(element).fontStyle,
    );
    assert.equal(
      parameterFontStyle,
      "italic",
    );
    const builtinTypeFontStyle: unknown = await editor
      .locator(".dsl-type-keyword")
        .first()
        .evaluate(
      (element: HTMLElement) => getComputedStyle(element).fontStyle,
    );
    assert.equal(
      builtinTypeFontStyle,
      "normal",
    );
    const declaredTypeFontStyle: unknown = await editor
      .locator(".dsl-type")
        .last()
        .evaluate(
      (element: HTMLElement) => getComputedStyle(element).fontStyle,
    );
    assert.equal(
      declaredTypeFontStyle,
      "normal",
    );
    const ownershipTargetTypeText: unknown = await editor.locator(".dsl-type").last().innerText();
    assert.equal(ownershipTargetTypeText, "Class");
    const updated: string =
      "Diagram\n  add(\n    value: Map<string, number>\n    )\nOWNS things: Thing[]";
    await editor.fill(updated);
    const editedClassHeadingText: unknown = await editor.locator(".cm-line").first().locator(".dsl-class-name").innerText();
    assert.equal(
      editedClassHeadingText,
      "Diagram",
    );
    const editedMethodName: unknown = await editor.locator(".dsl-method-name").innerText();
    assert.equal(editedMethodName, "add");
    const editedParameterName: unknown = await editor.locator(".dsl-parameter").first().innerText();
    assert.equal(
      editedParameterName,
      "value",
    );
    const editedGenericTypeName: unknown = await editor.locator(".dsl-type").first().innerText();
    assert.equal(editedGenericTypeName, "Map");
    const editedRelationshipTargetType: unknown = await editor.locator(".dsl-type").last().innerText();
    assert.equal(editedRelationshipTargetType, "Thing");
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
