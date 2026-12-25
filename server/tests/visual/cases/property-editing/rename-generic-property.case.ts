import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page, setVisualClassesFromJson } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "renames a generic property and updates its class box without a DSL error",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/17 09:35", text: "I changed the name of the property from description to desc1 and received a DSL message even though the property was valid; the editor showed no red wavy underline." },
    ],
  },
};

export function registerRenameGenericPropertyCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClassesFromJson([
      {
        name: "Archetype",
        component: '',
        methods: [
          {
            name: "kind",
            overloads: [{ args: [{ arg: "+RO", t: "string" }] }]
          },
          {
            name: "description",
            overloads: [{ args: [{ arg: "+RO", t: "Readonly<ValueDescription>" }] }],
          },
          {
            name: "validate",
            overloads: [{
              args: [
              { arg: "input", t: "unknown" },
              { arg: "context", t: "ArchetypeContext" },
            ]
            }],
          },
        ],
        relations: [
          {
            kind: "UNK",
            name: "description",
            target: "ValueDescription",
            many: true,
          },
        ],
      },
      {
        name: "ArchetypeContext",
        component: '',
        methods: [
          { 
            name: "typeName", 
            overloads: [{ args: [{ arg: "+RO", t: "string" }] }] 
          },
        ],
        relations: [],
      },
      { 
        name: "ValueDescription",
        component: '', 
        methods: [], 
        relations: [], 
        state: "partial" 
      },
    ]);

    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor("Archetype");
    const editedText: string = text.replace(
      "description: Readonly<ValueDescription>",
      "desc1: Readonly<ValueDescription>",
    );
    assert.notEqual(editedText, text);

    await editor.fill(editedText);
    await page.getByText("Diagram is up to date", { exact: true }).waitFor();
    const classBox: Locator = page.locator(
      '[data-class-name="Archetype"]',
    );
    const renamedPropertyRow: Locator = classBox.locator('[data-method-tooltip^="desc1:"]');
    await renamedPropertyRow.waitFor();
    const renamedPropertyTooltip: string = await renamedPropertyRow.getAttribute("data-method-tooltip") ?? '';
    assert.equal(renamedPropertyTooltip, "desc1: ValueDescription");
    const visiblePropertyText: string = (await renamedPropertyRow.textContent()) ?? "";
    const visiblePropertyHasRenamedName: boolean = visiblePropertyText.startsWith("desc1:");
    assert.ok(visiblePropertyHasRenamedName);
    const visiblePropertyIncludesOldName: boolean = visiblePropertyText.includes("description:");
    assert.equal(visiblePropertyIncludesOldName, false);
    const dslErrorCountAfterRenamingProperty: number = await editor.locator(".dsl-error").count();
    assert.equal(dslErrorCountAfterRenamingProperty, 0);
  });
}
