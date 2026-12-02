import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { cleanupProjectWorkspace, connectProjectWorkspace } from './vscode-bridge-project-subfolders.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'displays all nested project folders when their workspace branches are expanded',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify nested tsconfig project folders appear recursively and hide with their collapsed parent.' }],
  },
};

export function registerVscodeBridgeProjectTreeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { mock, dialog }: Awaited<ReturnType<typeof connectProjectWorkspace>> = await connectProjectWorkspace();
    try {
      await dialog.getByRole('button', { name: 'Expand subfolders for CodAIgram' }).click();
      await dialog.getByRole('button', { name: 'Expand subfolders for Project One' }).click();
      await dialog.getByRole('checkbox', { name: 'Nested Project' }).waitFor({ state: 'visible' });
      await dialog.getByRole('button', { name: 'Collapse subfolders for CodAIgram' }).click();
      await dialog.getByRole('checkbox', { name: 'Nested Project' }).waitFor({ state: 'hidden' });
    } finally {
      await cleanupProjectWorkspace(mock);
    }
  });
}
