import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { cleanupProjectWorkspace, connectProjectWorkspace } from './vscode-bridge-project-subfolders.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'deselecting a workspace folder deselects its subfolders',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Unchecking a workspace folder with nested folders should uncheck all descendants while retaining unrelated folder selections.' }],
  },
};

export function registerVscodeBridgeParentDeselectsSubfoldersCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { mock, dialog }: Awaited<ReturnType<typeof connectProjectWorkspace>> = await connectProjectWorkspace();
    try {
      await dialog.getByRole('button', { name: 'Expand subfolders for CodAIgram' }).click();
      const projectOne: Locator = dialog.getByRole('checkbox', { name: 'Project One' });
      const projectTwo: Locator = dialog.getByRole('checkbox', { name: 'Project Two' });
      await projectOne.check();
      await projectTwo.check();
      await dialog.getByRole('button', { name: 'Expand subfolders for Project One' }).click();
      const nestedProject: Locator = dialog.getByRole('checkbox', { name: 'Nested Project' });
      const parentWorkspaceStartsSelected: boolean = await projectOne.isChecked();
      assert.equal(parentWorkspaceStartsSelected, true);
      const nestedWorkspaceStartsSelected: boolean = await nestedProject.isChecked();
      assert.equal(nestedWorkspaceStartsSelected, true);
      const unrelatedWorkspaceStartsSelected: boolean = await projectTwo.isChecked();
      assert.equal(unrelatedWorkspaceStartsSelected, true);

      await projectOne.uncheck();
      const parentWorkspaceIsDeselected: boolean = await projectOne.isChecked();
      assert.equal(parentWorkspaceIsDeselected, false);
      const nestedWorkspaceIsDeselectedWithParent: boolean = await nestedProject.isChecked();
      assert.equal(nestedWorkspaceIsDeselectedWithParent, false);
      const unrelatedWorkspaceRemainsSelected: boolean = await projectTwo.isChecked();
      assert.equal(unrelatedWorkspaceRemainsSelected, true);
    } finally {
      await cleanupProjectWorkspace(mock);
    }
  });
}
