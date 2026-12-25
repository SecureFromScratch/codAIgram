import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import type { EditorLineMetrics } from "../../support/visual-test-types.js";

function extractedServerTestCallback008(line: HTMLElement): EditorLineMetrics {
  const scroller: unknown = line.closest<HTMLElement>(".cm-scroller");
  if (!(scroller instanceof HTMLElement)) window.logAndThrow(new Error("Expected editor scroller."));
  return {
    width: line.getBoundingClientRect().width,
    height: line.getBoundingClientRect().height,
    whiteSpace: getComputedStyle(line).whiteSpace,
    viewport: scroller.clientWidth,
  };
}


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title:
    "keeps long editor lines unwrapped and accepts indented multiline methods",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "text editor: start without empty new line separators, but newlines are allowed and do not change meaning. empty space in general is allowed, but methods must be indented 2 spaces and there should be no line wrap. instead - methods can be split between lines like in java/python but indent of continuation lines must be at least 4 spaces." },
    ],
  },
};
export function registerLongLinesAndContinuationsCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const editor: Locator = page.getByRole("textbox", { name: "Diagram text", });
    const longName: string = "a".repeat(80);
    const longArguments: string = Array.from({ length: 50 }, (_value: unknown, index: number): string => `argument${String(index + 1).padStart(2, "0")}: string`).join(", ");
    await editor.fill(
      `Diagram\n  f(\n    name: string,\n\n      count: integer\n    )\n  ${longName}(${longArguments})\nOWNS classes: Class[]`,
    );
    await page.waitForFunction(
      () =>
        document
          .querySelector(".status")
          ?.textContent?.includes("up to date") === true,
    );
    const method: Locator = page
      .locator('[data-class-name="Diagram"] [data-method-tooltip]')
      .first();
    await method.waitFor();
    const renderedMethodTooltip: string = await method.getAttribute("data-method-tooltip") ?? '';
    assert.equal(
      renderedMethodTooltip,
      "f(name, count)\n-name: string\n-count: integer",
    );
    const dimensions: EditorLineMetrics = await page
      .locator(".cm-line")
      .filter({ hasText: longName })
      .evaluate(
      extractedServerTestCallback008,
    );
    const methodTooltipExceedsViewportWidth: boolean = dimensions.width > dimensions.viewport;
    assert.ok(
      methodTooltipExceedsViewportWidth,
      "long source line overflows horizontally",
    );
    const sourceLineUsesNoWrapStyle: boolean = ["pre", "nowrap"].includes(dimensions.whiteSpace);
    const sourceLineWrapStyleMessage: string = `source line does not wrap: ${dimensions.whiteSpace}`;
    assert.ok(
      sourceLineUsesNoWrapStyle,
      sourceLineWrapStyleMessage,
    );
    await editor.fill("Diagram\n  f(\n  name: string)");
    await page.waitForFunction(
      () =>
        document
          .querySelector(".status")
          ?.textContent?.includes("continuation") === true,
    );
    const continuationMethodTooltip: string = await method.getAttribute("data-method-tooltip") ?? '';
    assert.equal(
      continuationMethodTooltip,
      "f(name, count)\n-name: string\n-count: integer",
      "invalid edit retains the previous valid diagram",
    );
  });
}
