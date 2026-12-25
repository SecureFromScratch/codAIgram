import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page, setVisualClasses } from "../../test-support.js";
import { resetOwnershipEditor } from "../../support/editor-support.js";
import type { ClassDetailsT } from "../../../../dist/memory-repository.js";
import { onlyForTests } from '@codaigram/shared/class-types';


function extractedServerTestCallback037(): void {
  const app: { selectClass: (name: string) => void } | undefined =
        (window as Window & { __app?: { selectClass: (name: string) => void } }).__app;
  if (!app) window.logAndThrow(new Error("Application command hook is unavailable."));
  app.selectClass("ClassDiagram");
}

function extractedServerTestCallback038(_unused: unknown, index: number): ClassDetailsT { return onlyForTests.vv_ClassDetails.parse({
  name: `FarClass${String(index + 1).padStart(2, "0")}`,
  component: '',
  methods: [
      {
        name: "value",
        overloads: [{ args: [{ arg: "+RO", t: "string" }] }]
        },
    ],
  relations: [],
}); }

function extractedServerTestCallback039(targetName: string): GraphPosition {
  const canvas: HTMLElement = document.querySelector<HTMLElement>(".canvas") ?? window.logAndThrow(new Error("Expected the diagram canvas."));
  const target: Element = Array.from(
    document.querySelectorAll(".canvas [data-class-name]"),
  ).find((element: Element) : unknown => element.getAttribute("data-class-name") === targetName) ?? window.logAndThrow(new Error("Expected the target class in the graph."));
  const canvasBounds: DOMRect = canvas.getBoundingClientRect();
  const targetBounds: DOMRect = target.getBoundingClientRect();
  const maxLeft: number = Math.max(0, canvas.scrollWidth - canvas.clientWidth);
  const maxTop: number = Math.max(0, canvas.scrollHeight - canvas.clientHeight);
  const contentCenterX: number = targetBounds.left - canvasBounds.left + canvas.scrollLeft + targetBounds.width / 2;
  const contentCenterY: number = targetBounds.top - canvasBounds.top + canvas.scrollTop + targetBounds.height / 2;
  const expectedLeft: number = Math.max(0, Math.min(contentCenterX - canvas.clientWidth / 2, maxLeft));
  const expectedTop: number = Math.max(0, Math.min(contentCenterY - canvas.clientHeight / 2, maxTop));
  return {
    scrollLeft: canvas.scrollLeft,
    scrollTop: canvas.scrollTop,
    expectedLeft,
    expectedTop,
    maxLeft,
    maxTop,
    centeredHorizontally: expectedLeft > 0 && expectedLeft < maxLeft ? "centered" : "at-scroll-edge",
    centeredVertically: expectedTop > 0 && expectedTop < maxTop ? "centered" : "at-scroll-edge",
    fullyVisible: targetBounds.left >= canvasBounds.left && targetBounds.right <= canvasBounds.right && targetBounds.top >= canvasBounds.top && targetBounds.bottom <= canvasBounds.bottom ? "fully-visible" : "clipped",
  };
}



export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "Ctrl+G centers the class under the editor cursor in the graph",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/18 09:35", text: "add a test: standing on a class in the text editor and pressing ctrl+g scrolls the graph so that class is visibl, in the most centered position possible (thagt means centerred unless that cannot be acjeieved due to scroll edge)", },
    ],
  },
};

type CenteringStateT = "centered" | "at-scroll-edge";
type VisibilityStateT = "fully-visible" | "clipped";

interface GraphPosition {
  scrollLeft: number;
  scrollTop: number;
  expectedLeft: number;
  expectedTop: number;
  maxLeft: number;
  maxTop: number;
  centeredHorizontally: CenteringStateT;
  centeredVertically: CenteringStateT;
  fullyVisible: VisibilityStateT;
}

async function graphPosition(className: string): Promise<GraphPosition> {
  return page.evaluate(extractedServerTestCallback039, className);
}

export function registerEditorGoToClassCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const additionalClasses: readonly ClassDetailsT[] = Array.from({ length: 40 }, extractedServerTestCallback038);
    const classDiagram: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
      name: "ClassDiagram",
      component: '',
      methods: [],
      relations: [],
    });
    await setVisualClasses([classDiagram, ...additionalClasses]);
    await page.setViewportSize({ width: 1600, height: 500 });
    try {
      const { editor }: Awaited<ReturnType<typeof resetOwnershipEditor>> =
        await resetOwnershipEditor("FarClass17");
      const classHeading: Locator = editor
        .locator(".cm-line")
        .filter({ hasText: /^FarClass17$/ });
      await classHeading.click();
      await editor.press("Control+g");

      const farClassPosition: GraphPosition = await graphPosition("FarClass17");
      const farClassPositionDiagnostic: string = JSON.stringify(farClassPosition);
      assert.equal(farClassPosition.centeredHorizontally, "centered", farClassPositionDiagnostic);
      assert.equal(farClassPosition.centeredVertically, "centered", farClassPositionDiagnostic);
      assert.equal(farClassPosition.fullyVisible, "fully-visible", farClassPositionDiagnostic);
      const farClassScrollLeftIsCentered: boolean = Math.abs(farClassPosition.scrollLeft - farClassPosition.expectedLeft) <= 1;
      assert.ok(farClassScrollLeftIsCentered);
      const farClassScrollTopIsCentered: boolean = Math.abs(farClassPosition.scrollTop - farClassPosition.expectedTop) <= 1;
      assert.ok(farClassScrollTopIsCentered);

      await page.evaluate(extractedServerTestCallback037);
      await page.waitForFunction(() =>
        document.querySelector(".cm-content .cm-line")?.textContent === "ClassDiagram",
      );
      const firstHeading: Locator = editor.locator(".cm-line").first();
      await firstHeading.click();
      await editor.press("Control+g");
      const firstClassPosition: GraphPosition = await graphPosition("ClassDiagram");
      assert.equal(firstClassPosition.centeredHorizontally, "at-scroll-edge");
      assert.equal(firstClassPosition.centeredVertically, "at-scroll-edge");
      assert.equal(firstClassPosition.scrollLeft, 0);
      assert.equal(firstClassPosition.scrollTop, 0);
    } finally {
      await page.setViewportSize({ width: 1600, height: 1000 });
    }
  });
}
