import { test } from "node:test";
import { getSecondaryClassFixture } from "../../support/secondary-class-support.js";
import { verifySecondaryClassStructure } from "../../support/secondary-class-verifications.js";
export const TEST_CASE_METADATA: {
  testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  title: string;
  prompt: {
    availability: string;
    [archivedField: string]: unknown;
    history: { when: string; text: string; }[];
  };
} = {
  title:
    "ModificationHistory has correct isolated-class structure, bounds, highlighting, and badge",
  testType: 'playwright',
  prompt: {
    availability: "available",
    old: "Repeat DSL and graph behavior coverage for ModificationHistory in isolation.",
  
    history: [
      { when: "2026/11/15 09:35", text: "repeat all tests performed for the DSL and graph with just one class in the text editor for a second and third class.\nuses these class definitions:\nModification\n  by: string\n  at: datetime\n\nModificationHistory\n  modifications : Modification[]\n  push(newModification: Modification)\n  compact(maxModsToKeep: positive)" },
    ],
  },
};
export function registerModificationHistoryStructureCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await verifySecondaryClassStructure(
      getSecondaryClassFixture("ModificationHistory"),
    );
  });
}
