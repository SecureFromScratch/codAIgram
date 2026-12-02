import type { Locator } from "playwright";
import { page } from "../test-support.js";
import { logAndThrow } from "../logging.js";
interface EditorState {
  readonly editor: Locator;
  readonly text: string;
}
export async function resetOwnershipEditor(name: string = "ClassDiagram"): Promise<EditorState> {
  await page.reload();
  await page.waitForFunction(() => {
    const app: { selectClass?: unknown } | undefined = (window as Window & { __app?: { selectClass?: unknown } }).__app;
    return typeof app?.selectClass === "function";
  });
  await page.evaluate(selectClassInBrowser, name);
  await page.waitForFunction(isClassSelectedInBrowser, name);
  const editor: Locator = page.getByRole("textbox", { name: "Diagram text", });
  return {
    editor,
    text: (await editor.locator(".cm-line").allTextContents()).join("\n"),
  };
}

function selectClassInBrowser(className: string): void {
  const app: { selectClass: (name: string) => void } | undefined = (window as Window & { __app?: { selectClass: (name: string) => void } }).__app;
  if (!app) logAndThrow(new Error("Application command hook is unavailable."));
  app.selectClass(className);
}

function isClassSelectedInBrowser(className: string): boolean {
  const app: { getSelection: () => readonly string[] } | undefined = (window as Window & { __app?: { getSelection: () => readonly string[] } }).__app;
  return app?.getSelection().length === 1 && app.getSelection()[0] === className && document.querySelector('.cm-content .cm-line')?.textContent === className;
}
export async function waitForLinkLabels(
  labels: readonly string[],
): Promise<void> {
  await page.waitForFunction(linkLabelsMatch, labels);
}

function linkLabelsMatch(expected: readonly string[]): boolean {
  const actual: string[] = [...document.querySelectorAll(".joint-link text")]
    .map((item: Element): string => item.textContent);
  return JSON.stringify(actual) === JSON.stringify(expected);
}
