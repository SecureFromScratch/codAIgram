import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { test } from "node:test";
import { checkTooltipAtPanelEdge } from "../../support/tooltip-support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "fits the method tooltip when ClassDiagram is scrolled to the bottom",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "add 2 visual tests - when the ClassDiagram clasbox is at the top of the screen and when it's at the lowest position on the screen (using the scrollbar) and the mouse is hovered the tooltip appears and is not truncated by screen or graph-panel limits." },
    ],
  },
};
export function registerClassDiagramAtBottomTooltipCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await checkTooltipAtPanelEdge("bottom");
  });
}
