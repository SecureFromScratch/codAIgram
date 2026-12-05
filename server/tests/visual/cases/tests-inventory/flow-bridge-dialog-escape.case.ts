import type { Page } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualTests } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
type PageGetByRoleMethodT = Page['getByRole'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'closes the bridge link dialog when Escape is pressed',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'When bridge pairing is open, Escape should activate the dialog close behavior.' }],
  },
};

export function registerFlowBridgeDialogEscapeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualTests([{
      group: 'pairing',
      name: 'escape-closes-pairing',
      description: 'closes bridge pairing with Escape',
      prompt: 'Show the generated sequence diagram.',
      sourceFile: {
        workspaceFolder: 'mock-project',
        path: 'tests/escape.case.ts'
      },
      modifiedAt: '2026-11-30T00:00:00.000Z',
      flowFile: {
        workspaceFolder: 'mock-project',
        path: 'tests/escape.case.flow.json'
      },
    }]);
    await page.reload();
    await page.locator('.canvas').first().waitFor({ state: 'visible' });
    await page.getByRole('tab', { name: 'Tests' }).click();
    await assertLoadedPageHasNoScrollbars(page, 'Tests');
    await page.getByRole('button', { name: /escape-closes-pairing/u }).click();

    const settings: ReturnType<PageGetByRoleMethodT> = page.getByRole('dialog', { name: 'VS Code workspaces' });
    await settings.waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await settings.waitFor({ state: 'hidden' });
  });
}

