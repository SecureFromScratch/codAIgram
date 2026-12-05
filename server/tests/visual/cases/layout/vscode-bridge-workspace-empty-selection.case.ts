import type { Locator, Page } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { closeProjectFoldersPopup, connectAndOpenProjectFolders, MANY_PROJECT_FOLDERS, type ConnectedWorkspacePopup } from '../../semantic-project-folders.js';
type SetupDialogGetByRoleMethodT = Locator['getByRole'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'allows clearing all workspace folders but refuses to close without a selection',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Allow every workspace folder checkbox to be cleared. When the user tries to close the workspace picker with none selected, show a visible validation error and keep the picker open.' }],
  },
};

export function registerVscodeBridgeWorkspaceEmptySelectionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const setup: ConnectedWorkspacePopup = await connectAndOpenProjectFolders(MANY_PROJECT_FOLDERS);
    try {
      for (const folder of MANY_PROJECT_FOLDERS) {
        await setup.dialog.getByRole('checkbox', { name: folder.name, exact: true }).check();
      }
      for (const folder of MANY_PROJECT_FOLDERS) {
        await setup.dialog.getByRole('checkbox', { name: folder.name, exact: true }).uncheck();
      }

      for (const folder of MANY_PROJECT_FOLDERS) {
        const workspaceFolderIsSelected: boolean = await setup.dialog.getByRole('checkbox', { name: folder.name, exact: true }).isChecked();
        const unexpectedWorkspaceSelectionMessage: string = `${folder.name} is deselected`;
        assert.equal(workspaceFolderIsSelected, false, unexpectedWorkspaceSelectionMessage);
      }

      await setup.dialog.getByRole('button', { name: 'Close VS Code bridge settings' }).click();
      const selectionError: ReturnType<SetupDialogGetByRoleMethodT> = setup.dialog.getByRole('alert');
      await selectionError.waitFor({ state: 'visible' });
      const emptySelectionErrorText: string = await selectionError.innerText();
      const emptySelectionErrorPattern: RegExp = /select at least one workspace folder/i;
      assert.match(emptySelectionErrorText, emptySelectionErrorPattern);
      await setup.dialog.waitFor({ state: 'visible' });
    } finally {
      await closeProjectFoldersPopup(setup.mock);
    }
  });
}
