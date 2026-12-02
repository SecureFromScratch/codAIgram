import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { test } from "node:test";
import { verifyReferencedHiddenPartial } from "../../support/referenced-partial-class-verification.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "completes a hidden partial class referenced by a method argument",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "test: in the editor - if the name of a new class is written - it is ok (no error). if the name of a partial class mentioned by another class in the editor (either as a property type, method arg or references, such as OWNS) - it is ok, and changing it (i.e. by adding methods) changes that class." },
    ],
  },
};
export function registerCompleteMethodArgumentPartialCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await verifyReferencedHiddenPartial(
      "  accept(value: ArgumentType)",
      "ArgumentType",
    );
  });
}
