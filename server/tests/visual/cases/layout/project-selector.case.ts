import type { OptionalBrowserBoundsT } from '../../support/browser-bounds.js';
import assert from "node:assert/strict";
import type { Locator } from "playwright";
import { test } from "node:test";
import { page } from "../../test-support.js";
import type { TestCaseMetadata } from "../../../test-case-metadata.js";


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
    const selectedProjectName: string = await selector.inputValue();
    assert.equal(selectedProjectName, "mock-project");
    const availableProjectNames: string[] = await selector.locator("option").allTextContents();
    const expectedProjectNames: string[] = [
      "another",
      "mock-project",
      "New project",
    ];
    assert.deepEqual(availableProjectNames, expectedProjectNames);
    const selectorBounds: OptionalBrowserBoundsT = await selector.boundingBox();
    const toggleBounds: OptionalBrowserBoundsT = await toggle.boundingBox();
    assert.ok(selectorBounds);
    assert.ok(toggleBounds);
    assert.equal(selectorBounds.y, toggleBounds.y);
    const projectSelectorDoesNotOverlapSettingsButton: boolean = selectorBounds.x + selectorBounds.width <= toggleBounds.x;
    assert.ok(projectSelectorDoesNotOverlapSettingsButton);
  });
}
