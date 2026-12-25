import type { OptionalBrowserBoundsT } from '../../support/browser-bounds.js';
import assert from "node:assert/strict";
import type { Locator } from "playwright";
import { test } from "node:test";
import type { TestCaseMetadata } from "../../../test-case-metadata.js";
import { page } from "../../test-support.js";
import { jsonRoute } from "../../support/json-route.js";

interface VisualBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface LabelStyle {
  visibility: string;
  opacity: string;
  color: string;
}


function renderedTextBounds(element: Element): VisualBounds {
  const range: Range = document.createRange();
  range.selectNodeContents(element);
  const bounds: DOMRect = range.getBoundingClientRect();
  return {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height
  };
}

function computedLabelStyle(element: Element): LabelStyle {
  const style: CSSStyleDeclaration = getComputedStyle(element);
  return {
    visibility: style.visibility,
    opacity: style.opacity,
    color: style.color
  };
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "shows NO PROJECT clearly inside the empty project selector",
  testType: "playwright",
  prompt: {
    availability: "available",
    history: [
      { when: "2026/12/03 13:18", text: "Add a visual test that when getProjects returns no projects and NO PROJECT is displayed in the project selector, the label is clearly visible and not obscured by other selector controls." },
    ],
  },
};

export function registerProjectEmptyListVisibleCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const routePattern: string = "**/api/getProjects";
    await page.route(routePattern, jsonRoute([]));
    try {
      await page.reload();
      const selector: Locator = page.getByRole("combobox", { name: "Current project" });
      const noProjectLabel: Locator = page.getByText("NO PROJECT", { exact: true });
      const settingsButton: Locator = page.getByRole("button", { name: "Project settings" });
      await noProjectLabel.waitFor({ state: "visible" });
      await selector.hover();
      await settingsButton.waitFor({ state: "visible" });

      const selectorBounds: OptionalBrowserBoundsT = await selector.boundingBox();
      const textBounds: VisualBounds = await noProjectLabel.evaluate(renderedTextBounds);
      const settingsBounds: OptionalBrowserBoundsT = await settingsButton.boundingBox();
      assert.ok(selectorBounds);
      assert.ok(settingsBounds);
      const labelStyle: LabelStyle = await noProjectLabel.evaluate(computedLabelStyle);
      const labelIsVisible: boolean = labelStyle.visibility === "visible" && labelStyle.opacity === "1" && labelStyle.color !== "rgba(0, 0, 0, 0)";
      assert.equal(labelIsVisible, true);

      const labelFitsInsideSelector: boolean = textBounds.x >= selectorBounds.x
        && textBounds.y >= selectorBounds.y
        && textBounds.x + textBounds.width <= selectorBounds.x + selectorBounds.width - 60
        && textBounds.y + textBounds.height <= selectorBounds.y + selectorBounds.height;
      assert.equal(labelFitsInsideSelector, true);

      const labelDoesNotOverlapSettings: boolean = textBounds.x + textBounds.width <= settingsBounds.x
        || textBounds.x >= settingsBounds.x + settingsBounds.width
        || textBounds.y + textBounds.height <= settingsBounds.y
        || textBounds.y >= settingsBounds.y + settingsBounds.height;
      assert.equal(labelDoesNotOverlapSettings, true);
    } finally {
      await page.unroute(routePattern);
    }
  });
}
