import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";

type PanelBoundsT = Awaited<ReturnType<Locator["boundingBox"]>>;

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "toggles the bottom chat panel from the top bar",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/18 09:35", text: "add a button similar to this at top right corner of top bar.\nadd test - clicking this buttons toggles bottom panel that contains a chat window.", },
    ],
  },
};

export function registerChatPanelToggleCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const toggle: Locator = page.getByRole("button", { name: "Toggle chat panel", });
        const assertionValue1: unknown = await toggle.getAttribute("aria-expanded");
assert.equal(assertionValue1, "false");
        const assertionValue2: unknown = await page.getByRole("complementary", { name: "Chat panel" }).count();
assert.equal(assertionValue2, 0);

    await toggle.click();
    const chat: Locator = page.getByRole("complementary", { name: "Chat panel", });
    await chat.waitFor();
    await page.getByRole("textbox", { name: "Message" }).waitFor();
        const assertionValue3: unknown = await toggle.getAttribute("aria-expanded");
assert.equal(assertionValue3, "true");
        const assertionValue4: unknown = await chat.getByText("Ask a question about the current diagram.").isVisible();
assert.ok(assertionValue4);

    const panelBounds: Locator = chat;
    const bounds: PanelBoundsT = await panelBounds.boundingBox();
    assert.ok(bounds);
    const viewportHeight: number = await page.evaluate(() => window.innerHeight);
        const assertionValue5: unknown = Math.abs(bounds.y + bounds.height - viewportHeight) <= 1;
assert.ok(assertionValue5);

    await toggle.click();
        const assertionValue6: unknown = await page.getByRole("complementary", { name: "Chat panel" }).count();
assert.equal(assertionValue6, 0);
        const assertionValue7: unknown = await toggle.getAttribute("aria-expanded");
assert.equal(assertionValue7, "false");
  });
}
