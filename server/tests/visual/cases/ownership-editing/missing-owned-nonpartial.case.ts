import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from "node:assert/strict";
import { test } from "node:test";
import { page, setVisualClasses, VISUAL_CLASSES } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";
import type { ClassDetailsT } from "../../../../dist/memory-repository.js";
import type { ClassStateT } from '@codaigram/shared/class-types';


function withoutOwnedRelations(item: ClassDetailsT): ClassDetailsT {
  const className: string = item.name.exposeUnchecked();
  const state: ClassStateT | undefined = className === 'Class' ? undefined : item.state;
  return {
    name: item.name,
    component: '',
    sourceFile: item.sourceFile,
    methods: item.methods,
    relations: item.relations,
    ...(state ? { state } : {}),
    ...(item.usage ? { usage: item.usage } : {}),
    ...(item.modifiedAt ? { modifiedAt: item.modifiedAt } : {}),
    ...(item.aliasType !== undefined ? { aliasType: item.aliasType } : {}),
  };
}


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title:
    "preserves a non-partial target alongside the question mark when its owned type is missing",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "let's start updating dynamically from text to graph.\nadd a test - if OWNS keyword is removed/mangled - the line connecting to Class classbox is removed, classes:Class[] should be wavy-red-underlines to show syntax error.\nIf the OWNS keyword is retyped correctly - the line returns.\nAnother test: the Class[] type for classes is modified to Class (singular) - the arity of the line (*) is removed. also test for the other direction - singular to any-arity.\nIf the \"Class[]\" is removed completely - the Class classbox is replaced with a question mark, if Class is a partial class (otherwise it persists)." },
    ],
  },
};
export function registerMissingOwnedNonpartialCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const classes: ClassDetailsT[] = VISUAL_CLASSES.map(withoutOwnedRelations);
    await setVisualClasses(classes);
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    await editor.fill(text.replace("OWNS classes: Class[]", "OWNS classes:"));
    await page.waitForFunction(() =>
        [
          ...document.querySelectorAll(".joint-type-standard-rectangle text"),
        ].some((item: Element) : unknown => item.textContent === "?"),
    );
    const targets: string[] = await page
      .locator(".joint-type-standard-rectangle text")
        .allTextContents();
    const existingOwnedClassRemainsVisible: boolean = targets.includes("Class");
    const renderedClassLabels: string = JSON.stringify(targets);
    const existingOwnedClassFailureMessage: string = `Rendered class labels: ${renderedClassLabels}`;
    assert.ok(existingOwnedClassRemainsVisible, existingOwnedClassFailureMessage);
    const missingOwnedTypePlaceholderIsVisible: boolean = targets.includes("?");
    assert.ok(missingOwnedTypePlaceholderIsVisible);
  });
}
