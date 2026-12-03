import assert from "node:assert/strict";
import type { Locator } from "playwright";
import { test } from "node:test";
import { page } from "../../test-support.js";
import type { TestCaseMetadata } from "../../../test-case-metadata.js";

type LocatorBoundsT = Awaited<ReturnType<Locator["boundingBox"]>>;

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "shows the current project selector before the chat toggle with all projects and New project",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 09:35", text: "At the top right of the top bar, left of the chat panel toggle, show a combobox with the current project, all projects, and New project last." }],
  },
};

export function registerProjectSelectorCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const selector: Locator = page.getByRole("combobox", { name: "Current project" });
    const toggle: Locator = page.getByRole("button", { name: "Toggle chat panel" });
    await selector.waitFor();
        const assertionValue1: unknown = await selector.inputValue();
assert.equal(assertionValue1, "mock-project");
        const assertionValue2: unknown = await selector.locator("option").allTextContents();
const assertionValue3: unknown = [
      "another",
      "mock-project",
      "New project",
    ];
assert.deepEqual(assertionValue2, assertionValue3);
    const selectorBounds: LocatorBoundsT = await selector.boundingBox();
    const toggleBounds: LocatorBoundsT = await toggle.boundingBox();
    assert.ok(selectorBounds);
    assert.ok(toggleBounds);
    assert.equal(selectorBounds.y, toggleBounds.y);
        const assertionValue4: unknown = selectorBounds.x + selectorBounds.width <= toggleBounds.x;
assert.ok(assertionValue4);
  });
}
