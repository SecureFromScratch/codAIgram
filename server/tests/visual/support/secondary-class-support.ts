import type { Locator } from "playwright";
import { page } from "../test-support.js";
import { logAndThrow } from "../logging.js";
import { resetOwnershipEditor } from "./editor-support.js";
export interface SecondaryClassFixture {
  readonly name: string;
  readonly source: string;
  readonly members: readonly string[];
}
interface SecondaryClassIsolation {
  readonly editor: Locator;
  readonly selected: SecondaryClassFixture;
}
export const SECONDARY_CLASSES: readonly SecondaryClassFixture[] = [
  {
    name: "Modification",
    source: "Modification\n  by: string\n  at: datetime",
    members: ["by: string", "at: datetime"],
  },
  {
    name: "ModificationHistory",
    source:
      "ModificationHistory\n  modifications: Modification[]\n  push(newModification: Modification)\n  compact(maxModsToKeep: positive)",
    members: ["modifications: Modification[]", "push()", "compact()"],
  },
];
export function getSecondaryClassFixture(name: string): SecondaryClassFixture {
  const fixture: SecondaryClassFixture | undefined = SECONDARY_CLASSES.find(
    (item: SecondaryClassFixture) : unknown => item.name === name,
  );
  if (!fixture)
    logAndThrow(new Error(`No secondary class fixture named ${name}.`));
  return fixture;
}
export async function isolateSecondaryClass(
  name: string,
): Promise<SecondaryClassIsolation> {
  const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
    await resetOwnershipEditor();
  await editor.fill(
    `${text}\n\n${SECONDARY_CLASSES.map((item: SecondaryClassFixture) : string => item.source).join("\n\n")}`,
  );
  const target: Locator = page.locator(
    `[data-class-name="${name}"]`,
  );
  await target.waitFor();
  await target.dblclick();
  const selected: SecondaryClassFixture = getSecondaryClassFixture(name);
  await page.waitForFunction(
    (expected: string) =>
      [...document.querySelectorAll(".cm-content .cm-line")]
        .map((line: Element) : string => line.textContent)
        .join("\n") === expected,
    selected.source,
  );
  return { editor, selected };
}
