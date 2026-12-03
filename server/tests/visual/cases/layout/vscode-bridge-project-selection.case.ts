import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page } from '../../test-support.js';
import { cleanupProjectWorkspace, connectProjectWorkspace, PROMPT_RESPONSE } from './vscode-bridge-project-subfolders.support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'selects project subfolders and sends them as cwd and workFolders',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify project-folder selection can be toggled and selected folders are passed as chat cwd and workFolders.' }],
  },
};

export function registerVscodeBridgeProjectSelectionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const { mock, dialog }: Awaited<ReturnType<typeof connectProjectWorkspace>> = await connectProjectWorkspace();
    try {
      await dialog.getByRole('button', { name: 'Expand subfolders for CodAIgram' }).click();
      const projectOne: Locator = dialog.getByRole('checkbox', { name: 'Project One' });
      const projectTwo: Locator = dialog.getByRole('checkbox', { name: 'Project Two' });
      await projectTwo.check();
      await projectOne.check();
            const assertionValue1: unknown = await projectOne.isChecked();
assert.equal(assertionValue1, true);
      await projectOne.uncheck();
            const assertionValue2: unknown = await projectOne.isChecked();
assert.equal(assertionValue2, false);
      await projectOne.check();
            const assertionValue3: unknown = await projectOne.isChecked();
assert.equal(assertionValue3, true);
            const assertionValue4: unknown = await projectTwo.isChecked();
assert.equal(assertionValue4, true);

      await dialog.getByRole('button', { name: 'Close VS Code bridge settings' }).click();
      await page.getByRole('button', { name: 'Toggle chat panel' }).click();
      await page.getByRole('textbox', { name: 'Message' }).fill(PROMPT_RESPONSE.prompt);
      await page.getByRole('button', { name: 'Send' }).click();
      await page.getByText(PROMPT_RESPONSE.response, { exact: true }).waitFor({ state: 'visible' });
            const assertionValue5: unknown = await page.getByRole('alert').count();
assert.equal(assertionValue5, 0);
    } finally {
      await cleanupProjectWorkspace(mock);
    }
  });
}
