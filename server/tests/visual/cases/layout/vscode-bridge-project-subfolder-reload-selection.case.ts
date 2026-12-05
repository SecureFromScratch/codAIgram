import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { cleanupProjectWorkspace, connectProjectWorkspace } from './vscode-bridge-project-subfolders.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'remembers selected workspace subfolders after closing the popup and reloading',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Select nested workspace folders, close the workspace popup, reload the browser, and verify the same subfolders remain selected when reopening it.' }],
  },
};

export function registerVscodeBridgeProjectSubfolderReloadSelectionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { mock, dialog }: Awaited<ReturnType<typeof connectProjectWorkspace>> = await connectProjectWorkspace();
    try {
      await dialog.getByRole('button', { name: 'Expand subfolders for CodAIgram' }).click();
      await dialog.getByRole('button', { name: 'Expand subfolders for Project One' }).click();
      const nestedProject: Locator = dialog.getByRole('checkbox', { name: 'Nested Project' });
      const projectTwo: Locator = dialog.getByRole('checkbox', { name: 'Project Two' });
      await nestedProject.check();
      await projectTwo.check();
      const nestedProjectStartsSelected: boolean = await nestedProject.isChecked();
      assert.equal(nestedProjectStartsSelected, true);
      const secondProjectStartsSelected: boolean = await projectTwo.isChecked();
      assert.equal(secondProjectStartsSelected, true);

      await dialog.getByRole('button', { name: 'Close VS Code bridge settings' }).click();
      await page.reload();
      await page.waitForFunction(() => (window as Window & { __app?: { isVscodeBridgeConnected?: () => boolean } }).__app?.isVscodeBridgeConnected?.() === true, { timeout: 10_000 });
      const selector: Locator = page.getByRole('combobox', { name: 'Current project' });
      await selector.hover();
      await page.getByRole('button', { name: 'Project settings' }).click();

      const reopenedDialog: Locator = page.getByRole('dialog', { name: 'VS Code workspaces' });
      await reopenedDialog.locator('.vscode-workspace-list').waitFor({ state: 'visible', timeout: 10_000 });
      await reopenedDialog.getByRole('button', { name: 'Expand subfolders for CodAIgram' }).click();
      await reopenedDialog.getByRole('button', { name: 'Expand subfolders for Project One' }).click();
      const nestedProjectRemainsSelectedAfterReload: boolean = await reopenedDialog.getByRole('checkbox', { name: 'Nested Project' }).isChecked();
      assert.equal(nestedProjectRemainsSelectedAfterReload, true);
      const secondProjectRemainsSelectedAfterReload: boolean = await reopenedDialog.getByRole('checkbox', { name: 'Project Two' }).isChecked();
      assert.equal(secondProjectRemainsSelectedAfterReload, true);
      const firstProjectRemainsDeselectedAfterReload: boolean = await reopenedDialog.getByRole('checkbox', { name: 'Project One' }).isChecked();
      assert.equal(firstProjectRemainsDeselectedAfterReload, false);
    } finally {
      await cleanupProjectWorkspace(mock);
      await page.evaluate(() => window.localStorage.removeItem('codaigram.vscodeBridgeSession'));
    }
  });
}
