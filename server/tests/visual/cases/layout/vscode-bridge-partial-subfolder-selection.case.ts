import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { cleanupProjectWorkspace, connectProjectWorkspace } from './vscode-bridge-project-subfolders.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows a ghosted folder emoji when only some subfolders are selected',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'When a workspace folder has subfolders and only a subset is selected, show a ghosted folder emoji beside its name.' }],
  },
};

export function registerVscodeBridgePartialSubfolderSelectionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { mock, dialog }: Awaited<ReturnType<typeof connectProjectWorkspace>> = await connectProjectWorkspace();
    try {
      await dialog.getByRole('button', { name: 'Expand subfolders for CodAIgram' }).click();
      await dialog.getByRole('checkbox', { name: 'Project Two' }).check();

      const parentRow: Locator = dialog.getByRole('button', { name: 'Cycle selection for CodAIgram' }).locator('xpath=../../..');
      const partialSelection: Locator = parentRow.locator('.workspace-selection-partial');
      await partialSelection.waitFor({ state: 'visible' });
      const partialSelectionIcon: string = await partialSelection.innerText();
      assert.equal(partialSelectionIcon, '\u{1F4C1}');
      const partialSelectionAccessibleLabel: string | null = await partialSelection.getAttribute('aria-label');
      assert.equal(partialSelectionAccessibleLabel, 'Some subfolders selected');
      const partialSelectionIsVisuallyMuted: boolean = Number(await partialSelection.evaluate((element: HTMLElement): string => getComputedStyle(element).opacity)) < 1;
      assert.ok(partialSelectionIsVisuallyMuted);
    } finally {
      await cleanupProjectWorkspace(mock);
    }
  });
}
