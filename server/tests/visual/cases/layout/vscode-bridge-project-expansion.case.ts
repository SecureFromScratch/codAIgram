import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { cleanupProjectWorkspace, connectProjectWorkspace } from './vscode-bridge-project-subfolders.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'expands and collapses a workspace project-folder list',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify a workspace containing tsconfig projects has a working expand and collapse button.' }],
  },
};

export function registerVscodeBridgeProjectExpansionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { mock, dialog }: Awaited<ReturnType<typeof connectProjectWorkspace>> = await connectProjectWorkspace();
    try {
      const expand: Locator = dialog.getByRole('button', { name: 'Expand subfolders for CodAIgram' });
      await expand.waitFor({ state: 'visible' });
      await expand.click();
      await dialog.getByRole('checkbox', { name: 'Project One' }).waitFor({ state: 'visible' });
      await dialog.getByRole('checkbox', { name: 'Project Two' }).waitFor({ state: 'visible' });
      const collapse: Locator = dialog.getByRole('button', { name: 'Collapse subfolders for CodAIgram' });
      await collapse.click();
      await dialog.getByRole('checkbox', { name: 'Project One' }).waitFor({ state: 'hidden' });
      await dialog.getByRole('checkbox', { name: 'Project Two' }).waitFor({ state: 'hidden' });
    } finally {
      await cleanupProjectWorkspace(mock);
    }
  });
}
