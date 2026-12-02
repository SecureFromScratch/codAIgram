import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
export const TEST_CASE_METADATA: {
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  title: string;
  prompt: {
    availability: string;
    [archivedField: string]: unknown;
    history: { when: string; text: string; }[];
  };
} = {
  title: "keeps class boxes within 200 pixels",
  testType: 'playwright',
  prompt: {
    availability: "available",
    old: "Add a visual test that class boxes are no wider than 200 pixels.",
  
    history: [
      { when: "2026/11/15 09:35", text: "third test - class box is no more than 200px wide." },
    ],
  },
};
export function registerClassBoxWidthCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const widths: ClassBoxWidths = await page.evaluate(measureClassBoxWidthsInBrowser);
    assert.ok(
      widths.source <= 200,
      `ClassDiagram width is ${String(widths.source)}px`,
    );
    assert.ok(
      widths.target <= 200,
      `Class width is ${String(widths.target)}px`,
    );
  });
}

interface ClassBoxWidths {
  readonly source: number;
  readonly target: number;
}

function measureClassBoxWidthsInBrowser(): ClassBoxWidths {
  // UNTRUST-ALLOW-NULLISH: DOM queries are nullable by design; preserve a missing diagram node so the following assertion reports failed visual setup clearly.
  const source: Element | null = document.querySelector('[data-class-name="ClassDiagram"] rect[joint-selector="body"]');
  // UNTRUST-ALLOW-NULLISH: DOM queries are nullable by design; preserve a missing target node so the following assertion reports failed visual setup clearly.
  const target: Element | null = document.querySelector('[data-class-name="Class"] rect');
  if (!source || !target) window.logAndThrow(new Error("Expected class boxes."));
  return {
    source: source.getBoundingClientRect().width,
    target: target.getBoundingClientRect().width,
  };
}
