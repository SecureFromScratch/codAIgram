import assert from "node:assert/strict";
import type { Locator } from "playwright";
import { page } from "../test-support.js";
import type { EditorDecorationStyle } from "./visual-test-types.js";
export async function waitForMethodNames(
  className: string,
  names: readonly string[],
): Promise<void> {
  await page.waitForFunction(methodNamesMatch, { className, expected: names });
}

interface MethodNameWait {
  readonly className: string;
  readonly expected: readonly string[];
}

function methodNamesMatch(input: MethodNameWait): boolean {
  const actual: string[] = [...document.querySelectorAll(`[data-class-name="${input.className}"] [data-method-index]`)]
    .map((item: Element): string => item.textContent);
  return JSON.stringify(actual) === JSON.stringify(input.expected);
}
export async function assertRedWavyError(
  editor: Locator,
  expected: string,
): Promise<void> {
  const errors: Locator = editor.locator(".dsl-error");
  await errors.first().waitFor();
  const expectedMethodDiagnosticIsVisible: boolean = (await errors.allTextContents()).join("").includes(expected);
  assert.ok(expectedMethodDiagnosticIsVisible);
  const style: EditorDecorationStyle = await errors.first().evaluate(readErrorUnderlineStyle);
  const methodDiagnosticHasUnderline: boolean = style.line.includes("underline");
  assert.ok(methodDiagnosticHasUnderline);
  assert.equal(style.style, "wavy");
  assert.equal(style.color, "rgb(220, 38, 38)");
}

function readErrorUnderlineStyle(element: HTMLElement): { line: string; style: string; color: string } {
  return {
    line: getComputedStyle(element).textDecorationLine,
    style: getComputedStyle(element).textDecorationStyle,
    color: getComputedStyle(element).textDecorationColor,
  };
}
