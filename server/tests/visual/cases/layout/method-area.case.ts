import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectDiagram } from "../../support/diagram-inspection.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "keeps method text below the header and within class borders",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "second test: the text box with the methods text does not overflow into the class name area or outside the class borders." },
    ],
  },
};
export function registerMethodAreaCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const data: Awaited<ReturnType<typeof inspectDiagram>> =
      await inspectDiagram("ClassDiagram", "Class");
    {
      const expectedMethodNames: readonly string[] = [
        "addClass()",
        "addPartialClass()",
        "connectClasses()",
        "recalcLayout()",
      ];
      for (
        let __memberIndex: number = 0;
        __memberIndex < expectedMethodNames.length;
        __memberIndex += 1
      ) {
        const methodName: string = expectedMethodNames[__memberIndex]!;
        const methodNameAppearsInDiagramPanel: unknown = data.memberPanelText.includes(methodName);
        const methodNameMissingMessage: string = `${methodName} is present`;
        assert.ok(methodNameAppearsInDiagramPanel, methodNameMissingMessage);
      }
    }
    const ownershipKeywordIsOmittedFromDiagramPanel: unknown = !data.memberPanelText.includes("OWNS");
    assert.ok(
      ownershipKeywordIsOmittedFromDiagramPanel,
      "ownership is not displayed as a method",
    );
    const memberPanelStartsBelowHeader: unknown = data.bodyText.top >= data.header.bottom;
    assert.ok(
      memberPanelStartsBelowHeader,
      "body text does not overlap the heading area",
    );
    const memberPanelFitsHorizontallyInsideClassBox: unknown = data.bodyText.left >= data.box.left &&
        data.bodyText.right <= data.box.right;
    assert.ok(
      memberPanelFitsHorizontallyInsideClassBox,
      "body text fits horizontally",
    );
    const memberPanelFitsVerticallyInsideClassBox: unknown = data.bodyText.bottom <= data.box.bottom;
    assert.ok(
      memberPanelFitsVerticallyInsideClassBox,
      "body text fits vertically",
    );
  });
}
