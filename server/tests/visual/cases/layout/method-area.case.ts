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
      const __memberValues: readonly string[] = [
        "addClass()",
        "addPartialClass()",
        "connectClasses()",
        "recalcLayout()",
      ];
      for (
        let __memberIndex: number = 0;
        __memberIndex < __memberValues.length;
        __memberIndex += 1
      ) {
        const member: string = __memberValues[__memberIndex]!;
                const assertionValue1: unknown = data.bodyValue.includes(member);
const assertionValue2: unknown = `${member} is present`;
assert.ok(assertionValue1, assertionValue2);
      }
    }
        const assertionValue3: unknown = !data.bodyValue.includes("OWNS");
assert.ok(
      assertionValue3,
      "ownership is not displayed as a method",
    );
        const assertionValue4: unknown = data.bodyText.top >= data.header.bottom;
assert.ok(
      assertionValue4,
      "body text does not overlap the heading area",
    );
        const assertionValue5: unknown = data.bodyText.left >= data.box.left &&
        data.bodyText.right <= data.box.right;
assert.ok(
      assertionValue5,
      "body text fits horizontally",
    );
        const assertionValue6: unknown = data.bodyText.bottom <= data.box.bottom;
assert.ok(
      assertionValue6,
      "body text fits vertically",
    );
  });
}
