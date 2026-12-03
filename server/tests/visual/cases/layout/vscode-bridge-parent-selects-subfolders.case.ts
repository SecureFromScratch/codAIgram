import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { cleanupProjectWorkspace, connectProjectWorkspace } from './vscode-bridge-project-subfolders.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'selecting a workspace folder selects its subfolders',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Selecting a workspace folder with subfolders should also select every nested folder.' }],
  },
};

export function registerVscodeBridgeParentSelectsSubfoldersCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { mock, dialog }: Awaited<ReturnType<typeof connectProjectWorkspace>> = await connectProjectWorkspace();
    try {
      const parent: Locator = dialog.getByRole('checkbox', { name: 'CodAIgram' });
      await parent.check();
      await dialog.getByRole('button', { name: 'Expand subfolders for CodAIgram' }).click();
      await dialog.getByRole('button', { name: 'Expand subfolders for Project One' }).click();

            const assertionValue1: unknown = await parent.isChecked();
assert.equal(assertionValue1, true);
            const assertionValue2: unknown = await dialog.getByRole('checkbox', { name: 'Project One' }).isChecked();
assert.equal(assertionValue2, true);
            const assertionValue3: unknown = await dialog.getByRole('checkbox', { name: 'Nested Project' }).isChecked();
assert.equal(assertionValue3, true);
            const assertionValue4: unknown = await dialog.getByRole('checkbox', { name: 'Project Two' }).isChecked();
assert.equal(assertionValue4, true);
    } finally {
      await cleanupProjectWorkspace(mock);
    }
  });
}
