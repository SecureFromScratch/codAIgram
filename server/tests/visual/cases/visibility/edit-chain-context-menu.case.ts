import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page, setVisualClassesFromJson } from "../../test-support.js";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "opens a class context menu and edits its connected class chain",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/18 09:35", text: "add test: right clicking a classbox opens a context-menu. add test: the context-menu has an option called Edit chain (search by label, don't depend on its index). choosing it loads the clicked class first and all recursively connected classes into the editor using a DFS-style search; order after the first class is not important." },
    ],
  },
};

export function registerEditChainContextMenuCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClassesFromJson([
      {
        name: "Root",
        component: '',
        methods: [],
        relations: [
          { 
            kind: "OWNS", 
            name: "first", 
            target: "ChildA", 
            many: false 
          },
          { 
            kind: "REF", 
            name: "second", 
            target: "ChildB", 
            many: false 
          },
        ],
      },
      {
        name: "ChildA",
        component: '',
        methods: [],
        relations: [{ kind: "REF", name: "leaf", target: "Leaf", many: false }],
      },
      {
        name: "ChildB",
        component: '',
        methods: [],
        relations: [{ kind: "REF", name: "leaf", target: "Leaf", many: false }],
      },
      { name: "Leaf", component: '', methods: [], relations: [] },
      { 
        name: "Isolated", 
        component: '', 
        methods: [], 
        relations: [] },
    ]);
    await page.reload();
    await page.locator('[data-class-name="Root"]').waitFor();

    await page.locator('[data-class-name="Root"]').click({ button: "right" });
    const menu: Locator = page.getByRole("menu", { name: "Class actions", });
    await menu.waitFor();
    const editChain: Locator = menu.getByRole("menuitem", { name: "Edit chain", });
    await editChain.waitFor();
    await editChain.click();

    const editor: Locator = page.getByRole("textbox", { name: "Diagram text", });
    await page.waitForFunction(() =>
      document.querySelector(".cm-content")?.textContent?.includes("ChildA") === true,
    );
    const lines: string[] = await editor.locator(".cm-line").allTextContents();
    const classNames: readonly string[] = ["Root", "ChildA", "ChildB", "Leaf", "Isolated"];
    const displayedClasses: string[] = lines.filter((line: string) : unknown =>
      classNames.includes(line.trim()),
    );

    const firstEditedClassName: string | undefined = displayedClasses.at(0);
    assert.equal(firstEditedClassName, "Root");
    const displayedClassNameSet: Set<string> = new Set(displayedClasses);
    const expectedChainedClassNames: Set<string> = new Set(["Root", "ChildA", "ChildB", "Leaf"]);
    assert.deepEqual(displayedClassNameSet, expectedChainedClassNames);
    const contextMenuCountAfterChoosingEditChain: number = await menu.count();
    assert.equal(contextMenuCountAfterChoosingEditChain, 0);
  });
}
