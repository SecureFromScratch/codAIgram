import type { OptionalBrowserBoundsT } from '../../support/browser-bounds.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "toggles the bottom chat panel from the top bar",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/18 09:35", text: "add a button similar to this at top right corner of top bar.\nadd test - clicking this buttons toggles bottom panel that contains a chat window." },
    ],
  },
};

export function registerChatPanelToggleCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const toggle: Locator = page.getByRole("button", { name: "Toggle chat panel", });
    const chatPanelStartsCollapsed: string = await toggle.getAttribute("aria-expanded") ?? '';
    assert.equal(chatPanelStartsCollapsed, "false");
    const initialChatPanelCount: number = await page.getByRole("complementary", { name: "Chat panel" }).count();
    assert.equal(initialChatPanelCount, 0);

    await toggle.click();
    const chat: Locator = page.getByRole("complementary", { name: "Chat panel", });
    await chat.waitFor();
    await page.getByRole("textbox", { name: "Message" }).waitFor();
    const chatPanelIsExpanded: string = await toggle.getAttribute("aria-expanded") ?? '';
    assert.equal(chatPanelIsExpanded, "true");
    const chatPromptIsVisible: boolean = await chat.getByText("Ask a question about the current diagram.").isVisible();
    assert.ok(chatPromptIsVisible);

    const panelBounds: Locator = chat;
    const bounds: OptionalBrowserBoundsT = await panelBounds.boundingBox();
    assert.ok(bounds);
    const viewportHeight: number = await page.evaluate(() => window.innerHeight);
    const chatPanelReachesViewportBottom: boolean = Math.abs(bounds.y + bounds.height - viewportHeight) <= 1;
    assert.ok(chatPanelReachesViewportBottom);

    await toggle.click();
    const chatPanelCountAfterClosing: number = await page.getByRole("complementary", { name: "Chat panel" }).count();
    assert.equal(chatPanelCountAfterClosing, 0);
    const chatPanelIsCollapsedAgain: string = await toggle.getAttribute("aria-expanded") ?? '';
    assert.equal(chatPanelIsCollapsedAgain, "false");
  });
}
