import assert from "node:assert/strict";
import type { Locator } from "playwright";
import { test } from "node:test";
import { page } from "../../test-support.js";
import type { TestCaseMetadata } from "../../../test-case-metadata.js";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "does not show a tooltip for a project name that fits in the combobox",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/19 09:35", text: "Hovering over a short project name that fits in the combobox must not show a tooltip.", },
    ],
  },
};

export function registerProjectShortNameNoTooltipCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const selector: Locator = page.getByRole("combobox", { name: "Current project" });
    await selector.waitFor();
    const selectedProjectName: string = await selector.inputValue();
    assert.equal(selectedProjectName, "mock-project");
    await selector.hover();
    const tooltipCountForUntruncatedProjectName: number = await page.getByRole("tooltip").count();
    assert.equal(tooltipCountForUntruncatedProjectName, 0);
  });
}
