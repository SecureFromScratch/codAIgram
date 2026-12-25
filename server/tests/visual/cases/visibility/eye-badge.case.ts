import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { logAndThrow } from '../../logging.js';
import { page } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title:
    "renders a filled circular eye badge at the top left of editor-visible classes",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "add a test: classes currently displayed in the text area have an open-eye emoji at the top left corner, as a badge (the eye emoji is within a small filled circle)." },
    ],
  },
};
export function registerEyeBadgeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { editor, text }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
      await resetOwnershipEditor();
    await editor.fill(`${text}\n\nClass\n  isPartial: bool`);
    const badges: Locator =
      page.locator("[data-eye-badge]");
    await page.waitForFunction(
      () => document.querySelectorAll("[data-eye-badge]").length === 2,
    );
    {
      const renderedEyeBadgeLocators: readonly Locator[] =
        await badges.all();
      for (
        let __badgeIndex: number = 0;
        __badgeIndex < renderedEyeBadgeLocators.length;
        __badgeIndex += 1
      ) {
        const badge: Locator =
          renderedEyeBadgeLocators[__badgeIndex]!;
        const info: EyeBadgeInfo = await badge.evaluate(readEyeBadgeInfo);
        const badgeDisplaysEyeGlyph: unknown = info.text?.includes("\u{1F441}") === true;
        assert.ok(badgeDisplaysEyeGlyph);
        const badgeHasFilledCircle: unknown = info.circle && info.circle !== "none";
        assert.ok(badgeHasFilledCircle);
        const badgeIsCompactAndCircular: unknown = Math.abs(info.width - info.height) <= 2 && info.width <= 32;
        assert.ok(
          badgeIsCompactAndCircular,
          "badge is a small circle",
        );
        if (typeof info.boxLeft !== "number" || typeof info.boxTop !== "number") logAndThrow(new Error("Badge belongs to a class box."));
        const badgeOverlapsClassBoxTopLeft: unknown = Math.abs(info.left - info.boxLeft) <= info.width &&
          Math.abs(info.top - info.boxTop) <= info.height;
        assert.ok(
          badgeOverlapsClassBoxTopLeft,
          "badge is at the class box top left",
        );
      }
    }
  });
}

interface EyeBadgeInfo {
  readonly text: string;
  readonly circle: string;
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly top: number;
  readonly boxLeft: number;
  readonly boxTop: number;
}

function readEyeBadgeInfo(element: Element): EyeBadgeInfo {
  const circle: unknown = element.querySelector("circle");
  const parentBox: unknown = element.closest(".joint-element");
  if (!(circle instanceof Element) || !(parentBox instanceof Element)) {
    window.logAndThrow(new Error("Expected the eye badge and class box."));
  }
  const box: unknown = parentBox.querySelector("rect");
  if (!(box instanceof Element)) window.logAndThrow(new Error("Expected the eye badge's class rectangle."));
  const bounds: DOMRect = element.getBoundingClientRect();
  const boxBounds: DOMRect = box.getBoundingClientRect();
  return {
    text: element.textContent ?? '',
    circle: getComputedStyle(circle).fill,
    width: bounds.width,
    height: bounds.height,
    left: bounds.left,
    top: bounds.top,
    boxLeft: boxBounds.left,
    boxTop: boxBounds.top,
  };
}
