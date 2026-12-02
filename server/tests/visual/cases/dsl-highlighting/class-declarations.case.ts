import assert from "node:assert/strict";
import { test } from "node:test";
import { resetOwnershipEditor } from "../../support/editor-support.js";

function readHighlightedClassDeclarations(lines: readonly Element[]): HighlightedClassDeclaration[] {
  function isClassNameLine(line: Element): boolean {
    return /^[A-Za-z_][A-Za-z0-9_]*$/.test(line.textContent ?? "");
  }
  function highlightedClassDeclaration(line: Element): HighlightedClassDeclaration {
    const span: ReturnType<HTMLElement["querySelector"]> = line.querySelector<HTMLElement>(".dsl-class-name");
    if (!span) window.logAndThrow(new Error("Expected a highlighted class name."));
    const style: CSSStyleDeclaration = getComputedStyle(span);
    return {
      name: line.textContent ?? "",
      marked: span.textContent ?? "",
      color: style.color,
      weight: style.fontWeight,
      italic: style.fontStyle,
      decoration: style.textDecorationLine,
    };
  }
  return lines.filter(isClassNameLine).map(highlightedClassDeclaration);
}

interface HighlightedClassDeclaration {
  readonly name: string;
  readonly marked: string;
  readonly color: string | undefined;
  readonly weight: string | undefined;
  readonly italic: string | undefined;
  readonly decoration: string | undefined;
}

export const TEST_CASE_METADATA: {
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  title: string;
  prompt: {
    availability: string;
    [archivedField: string]: unknown;
    history: { when: string; text: string; }[];
  };
} = {
  title: "styles every class declaration in the editor",
  testType: 'playwright',
  prompt: {
    availability: "available",
    old: "Find every class name in the text editor and verify its color, bold, italic, and underline styles.",
  
    history: [
      { when: "2026/11/15 09:35", text: "write a test for the text editor:\nfind all class names. for each one verify the style (color, bold, italic, underline) is correct" },
    ],
  },
};
export function registerClassDeclarationHighlightingCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    const source: string = `${text}\n\nModification\n  by: string\n  at: datetime\n\nModificationHistory\n  modifications: Modification[]\n  push(newModification: Modification)\n\nPartial`;
    await editor.fill(source);
    const declarations: readonly HighlightedClassDeclaration[] = await editor.locator(".cm-line").evaluateAll(readHighlightedClassDeclarations);
    assert.deepEqual(declarations.map((item: HighlightedClassDeclaration): string => item.name), ["ClassDiagram", "Modification", "ModificationHistory", "Partial"]);
    for (const item of declarations) {
      assert.equal(item.marked, item.name, `${item.name} is fully highlighted`);
      assert.equal(item.color, "rgb(38, 60, 115)", `${item.name} color`);
      assert.ok(Number(item.weight) >= 700, `${item.name} is bold`);
      assert.equal(item.italic, "italic", `${item.name} is italic`);
      assert.ok(item.decoration?.includes("underline") === true, `${item.name} is underlined`);
    }
  });
}
