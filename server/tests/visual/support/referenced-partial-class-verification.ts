import assert from "node:assert/strict";
import { logAndThrow } from "../logging.js";
import { page } from "../test-support.js";
import { resetOwnershipEditor } from "./editor-support.js";
export async function verifyReferencedHiddenPartial(
  reference: string,
  name: string,
): Promise<void> {
  const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
    await resetOwnershipEditor();
  const relation: string | undefined = text.split("\n").find((line: string) : unknown => line.startsWith("OWNS "));
  if (!relation) logAndThrow(new Error("Expected the ClassDiagram ownership relation."));
  const owner: string = text.replace(relation, `${reference}\n${relation}`);
  await editor.fill(`${owner}\n\n${name}`);
  await page.locator('[data-class-name="ClassDiagram"]').dblclick();
  await page.waitForFunction(
    (expected: string) =>
      [...document.querySelectorAll(".cm-content .cm-line")]
        .map((line: Element) : string => line.textContent)
        .join("\n") === expected,
    owner,
  );
  await editor.fill(`${owner}\n\n${name}`);
  const initialDslErrorCount: number = await editor.locator(".dsl-error").count();
  assert.equal(initialDslErrorCount, 0);
  await editor.fill(`${owner}\n\n${name}\n  added()`);
  await page.waitForFunction(
    (className: string) =>
      document
        .querySelector(`[data-class-name="${className}"]`)
        ?.textContent?.includes("added") === true,
    name,
  );
  const resolvedPartialClassDslErrorCount: number = await editor.locator(".dsl-error").count();
  assert.equal(resolvedPartialClassDslErrorCount, 0);
}
