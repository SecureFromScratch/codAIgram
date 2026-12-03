import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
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
      const __badgeValues: readonly Locator[] =
        await badges.all();
      for (
        let __badgeIndex: number = 0;
        __badgeIndex < __badgeValues.length;
        __badgeIndex += 1
      ) {
        const badge: Locator =
          __badgeValues[__badgeIndex]!;
        const info: EyeBadgeInfo = await badge.evaluate(readEyeBadgeInfo);
                const assertionValue1: unknown = info.text?.includes("\u{1F441}") === true;
assert.ok(assertionValue1);
                const assertionValue2: unknown = info.circle && info.circle !== "none";
assert.ok(assertionValue2);
                const assertionValue3: unknown = Math.abs(info.width - info.height) <= 2 && info.width <= 32;
assert.ok(
          assertionValue3,
          "badge is a small circle",
        );
                const assertionValue4: unknown = typeof info.boxLeft === "number" && typeof info.boxTop === "number";
assert.ok(
          assertionValue4,
          "badge belongs to a class box",
        );
                const assertionValue5: unknown = Math.abs(info.left - info.boxLeft) <= info.width &&
            Math.abs(info.top - info.boxTop) <= info.height;
assert.ok(
          assertionValue5,
          "badge is at the class box top left",
        );
      }
    }
  });
}

interface EyeBadgeInfo {
  readonly text: Node["textContent"];
  readonly circle: string;
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly top: number;
  readonly boxLeft: number | undefined;
  readonly boxTop: number | undefined;
}

function readEyeBadgeInfo(element: Element): EyeBadgeInfo {
            const circle: ReturnType<Element["querySelector"]> =
              element.querySelector("circle");
            const box: ReturnType<Element["querySelector"]> | undefined = element
              .closest(".joint-element")
              ?.querySelector("rect");
            const bounds: DOMRect = element.getBoundingClientRect();
            const boxBounds: DOMRect | undefined = box?.getBoundingClientRect();
            return {
              text: element.textContent,
              circle: circle ? getComputedStyle(circle).fill : "",
              width: bounds.width,
              height: bounds.height,
              left: bounds.left,
              top: bounds.top,
              boxLeft: boxBounds?.left,
              boxTop: boxBounds?.top,
            };
}
