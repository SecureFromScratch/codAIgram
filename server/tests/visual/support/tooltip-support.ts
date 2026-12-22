import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { page } from "../test-support.js";
export type TooltipPanelEdgeT = "top" | "bottom";

export async function movePointerToClassboxNameHeader(nameOfClassbox: string): Promise<void> {
  const classboxNameHeader: Locator = page.locator(
    `[data-class-name="${nameOfClassbox}"] text[joint-selector="headerText"], [data-class-name="${nameOfClassbox}"] text[joint-selector="label"]`,
  );
  await classboxNameHeader.waitFor({ state: "visible" });
  await classboxNameHeader.hover();
}

export async function assertTooltipShown(): Promise<Locator> {
  const tooltip: Locator = page.getByRole("tooltip");
  await tooltip.waitFor({ state: "visible" });
  const tooltipIsVisible: boolean = await tooltip.isVisible();
  assert.equal(tooltipIsVisible, true, "The tooltip should be visible.");
  return tooltip;
}

export async function movePointerToAnywhereOnTooltip(): Promise<void> {
  await page.getByRole("tooltip").hover();
}

export async function movePointerToAreaWithoutAnyClassboxes(): Promise<void> {
  const emptyArea: PointerLocation = await page.evaluate(findAreaWithoutClassboxesInBrowser);
  await page.mouse.move(emptyArea.x, emptyArea.y);
}

export async function assertTooltipRemoved(): Promise<void> {
  const tooltip: Locator = page.getByRole("tooltip");
  await tooltip.waitFor({ state: "detached" });
  const remainingTooltipCount: number = await tooltip.count();
  assert.equal(remainingTooltipCount, 0, "The tooltip should be removed from the page.");
}

interface PointerLocation {
  readonly x: number;
  readonly y: number;
}

function findAreaWithoutClassboxesInBrowser(): PointerLocation {
  const viewportWidth: number = document.documentElement.clientWidth;
  const viewportHeight: number = document.documentElement.clientHeight;
  const candidateLocations: readonly PointerLocation[] = [
    { x: 2, y: 2 },
    { x: viewportWidth - 2, y: 2 },
    { x: 2, y: viewportHeight - 2 },
    { x: viewportWidth - 2, y: viewportHeight - 2 },
  ];
  for (const location of candidateLocations) {
    // UNTRUST-ALLOW-NULLISH: A pointer can land outside every document element, and elementFromPoint reports that absence so the tooltip helper can keep its current safe coordinate.
    const target: Element | null = document.elementFromPoint(location.x, location.y);
    if (!target || !target.closest("[data-class-name], [role='tooltip']")) return location;
  }
  window.logAndThrow(new Error("Could not find a viewport corner outside all classboxes and tooltips."));
}

export async function checkTooltipAtPanelEdge(
  edge: TooltipPanelEdgeT,
): Promise<void> {
  await page.setViewportSize({ width: 1600, height: 440 });
  try {
    const canvas: Locator = page.locator(".canvas");
    await canvas.evaluate(scrollDiagramToEdgeInBrowser, edge);
    const placement: TooltipPlacement = await canvas.evaluate(readTooltipPlacementInBrowser);
    assert.ok(placement.scrollTop > 0, "the graph scrollbar was used");
    const tooltipIsNearViewportEdge: boolean = Math.abs(edge === "top" ? placement.topGap : placement.bottomGap) <= 4;
    const tooltipPlacementFailureMessage: string = `class box is at the ${edge} of the graph panel`;
    assert.ok(
       tooltipIsNearViewportEdge,
      tooltipPlacementFailureMessage,
    );
    await page
      .locator('[data-class-name="ClassDiagram"] [data-method-index]')
      .first()
      .hover();
    const tooltip: Locator = page.getByRole("tooltip");
    await tooltip.waitFor();
    const bounds: TooltipBounds = await tooltip.evaluate(readTooltipBoundsInBrowser);
    const tooltipContainsFullPublicMethodsSignature: boolean = bounds.text.includes("publicMethods") && bounds.text.includes("string[]");
    assert.ok(
       tooltipContainsFullPublicMethodsSignature,
      "full signature and type details are visible",
    );
    assert.ok(
      bounds.tip.top >= bounds.panel.top && bounds.tip.bottom <= bounds.panel.bottom,
      "tooltip fits vertically in the graph panel",
    );
    assert.ok(
      bounds.tip.left >= bounds.panel.left && bounds.tip.right <= bounds.panel.right,
      "tooltip fits horizontally in the graph panel",
    );
    const tooltipFitsWithinViewport: boolean = bounds.tip.top >= 0 &&
        bounds.tip.bottom <= bounds.height &&
        bounds.tip.left >= 0 &&
        bounds.tip.right <= bounds.width;
    assert.ok(
       tooltipFitsWithinViewport,
      "tooltip fits inside the screen",
    );
    assert.ok(
      bounds.scrollHeight <= bounds.clientHeight + 1,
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
