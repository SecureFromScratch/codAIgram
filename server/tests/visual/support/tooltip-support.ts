import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { page } from "../test-support.js";
export type TooltipPanelEdgeT = "top" | "bottom";
export async function checkTooltipAtPanelEdge(
  edge: TooltipPanelEdgeT,
): Promise<void> {
  await page.setViewportSize({ width: 1600, height: 440 });
  try {
    const canvas: Locator = page.locator(".canvas");
    await canvas.evaluate(scrollDiagramToEdgeInBrowser, edge);
    const placement: TooltipPlacement = await canvas.evaluate(readTooltipPlacementInBrowser);
        const assertionValue1: unknown = placement.scrollTop > 0;
assert.ok(assertionValue1, "the graph scrollbar was used");
        const assertionValue2: unknown = Math.abs(edge === "top" ? placement.topGap : placement.bottomGap) <= 4;
const assertionValue1: unknown = `class box is at the ${edge} of the graph panel`;
assert.ok(
      assertionValue2,
      assertionValue1,
    );
    await page
      .locator('[data-class-name="ClassDiagram"] [data-method-index="0"]')
      .hover();
    const tooltip: Locator = page.getByRole("tooltip");
    await tooltip.waitFor();
    const bounds: TooltipBounds = await tooltip.evaluate(readTooltipBoundsInBrowser);
        const assertionValue3: unknown = bounds.text.includes("publicMethods") && bounds.text.includes("string[]");
assert.ok(
      assertionValue3,
      "full signature and type details are visible",
    );
        const assertionValue4: unknown = bounds.tip.top >= bounds.panel.top &&
        bounds.tip.bottom <= bounds.panel.bottom;
assert.ok(
      assertionValue4,
      "tooltip fits vertically in the graph panel",
    );
        const assertionValue5: unknown = bounds.tip.left >= bounds.panel.left &&
        bounds.tip.right <= bounds.panel.right;
assert.ok(
      assertionValue5,
      "tooltip fits horizontally in the graph panel",
    );
        const assertionValue6: unknown = bounds.tip.top >= 0 &&
        bounds.tip.bottom <= bounds.height &&
        bounds.tip.left >= 0 &&
        bounds.tip.right <= bounds.width;
assert.ok(
      assertionValue6,
      "tooltip fits inside the screen",
    );
        const assertionValue7: unknown = bounds.scrollHeight <= bounds.clientHeight + 1;
assert.ok(
      assertionValue7,
      "tooltip content is not clipped",
    );
  } finally {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.locator(".canvas").evaluate(resetCanvasScrollInBrowser);
    await page.mouse.move(2, 2);
  }
}

function scrollDiagramToEdgeInBrowser(element: Element, edgeName: TooltipPanelEdgeT): void {
  const box: ReturnType<Element["querySelector"]> = element.querySelector('[data-class-name="ClassDiagram"]');
  const viewport: DOMRect = element.getBoundingClientRect();
  if (!box) window.logAndThrow(new Error("Expected the ClassDiagram box."));
  const rectangle: DOMRect = box.getBoundingClientRect();
  element.scrollTop += edgeName === "top"
    ? rectangle.top - viewport.top - 2
    : rectangle.bottom - viewport.bottom + 2;
}

function readTooltipPlacementInBrowser(element: Element): TooltipPlacement {
  const box: ReturnType<Element["querySelector"]> = element.querySelector('[data-class-name="ClassDiagram"]');
  if (!box) window.logAndThrow(new Error("Expected the ClassDiagram box."));
  const rectangle: DOMRect = box.getBoundingClientRect();
  const panel: DOMRect = element.getBoundingClientRect();
  return {
    topGap: rectangle.top - panel.top,
    bottomGap: panel.bottom - rectangle.bottom,
    scrollTop: element.scrollTop,
  };
}

interface TooltipPlacement {
  readonly topGap: number;
  readonly bottomGap: number;
  readonly scrollTop: number;
}

interface TooltipBounds {
  readonly tip: DOMRect;
  readonly panel: DOMRect;
  readonly width: number;
  readonly height: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
  readonly text: string;
}

function readTooltipBoundsInBrowser(element: HTMLElement): TooltipBounds {
  const panel: ReturnType<Element["closest"]> = element.closest(".graph-pane");
  if (!panel) window.logAndThrow(new Error("Expected the graph pane."));
  return {
    tip: element.getBoundingClientRect(),
    panel: panel.getBoundingClientRect(),
    width: window.innerWidth,
    height: window.innerHeight,
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
    text: element.innerText,
  };
}

function resetCanvasScrollInBrowser(element: Element): void {
  element.scrollTop = 0;
}
