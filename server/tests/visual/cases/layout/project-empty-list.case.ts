import assert from "node:assert/strict";
import type { Locator } from "playwright";
import { test } from "node:test";
import { page } from "../../test-support.js";
import type { TestCaseMetadata } from "../../../test-case-metadata.js";
import { jsonRoute } from '../../support/json-route.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "shows NO PROJECT and only New project when getProjects is empty",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/19 09:35", text: "If getProjects returns an empty list, the project combobox shows NO PROJECT, and opening its arrow shows only the New project option." }],
  },
};

export function registerProjectEmptyListCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const routePattern: string = "**/api/getProjects";
    await page.route(routePattern, jsonRoute([]));
    try {
      await page.reload();
      const selector: Locator = page.getByRole("combobox", { name: "Current project" });
      const noProjectLabel: Locator = page.locator(".project-no-project-label");
      await noProjectLabel.waitFor({ state: "visible" });
      const emptyInventoryProjectLabel: string | null = await noProjectLabel.textContent();
      assert.equal(emptyInventoryProjectLabel, "NO PROJECT");
      const emptyInventoryProjectOptions: string[] = await selector.locator("option").allTextContents();
      const expectedEmptyInventoryOptions: string[] = ["New project"];
      assert.deepEqual(emptyInventoryProjectOptions, expectedEmptyInventoryOptions);

      await selector.click();
      await selector.selectOption({ label: "New project" });
      await page.getByRole("dialog", { name: "New project" }).waitFor({ state: "visible" });
    } finally {
      await page.unroute(routePattern);
    }
  });
}
