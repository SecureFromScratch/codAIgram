import type { Page, Locator } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualTests } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
type PageGetByRoleMethodT = Page['getByRole'];
type PageLocatorMethodT = Page['locator'];
type GraphPanelGetByRoleMethodT = Locator['getByRole'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows bridge connection guidance and a pairing action when a flow is selected offline',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Selecting a test flow while disconnected opens bridge pairing. If the user closes pairing without a link, keep a graph-panel error and a button that reopens pairing.' }],
  },
};

const PROJECT_NAME: string = 'mock-project';
const FLOW_FILE: string = 'tests/connection-required.case.flow.json';

export function registerFlowConnectRequiredActionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualTests([{
      group: 'pairing',
      name: 'connection-required',
      description: 'requires an active bridge connection',
      prompt: 'Show the generated sequence diagram.',
      sourceFile: {
        workspaceFolder: PROJECT_NAME,
        path: 'tests/connection-required.case.ts'
      },
      modifiedAt: '2026-11-30T00:00:00.000Z',
      flowFile: { workspaceFolder: PROJECT_NAME, path: FLOW_FILE },
    }]);
    await page.reload();
    await page.locator('.canvas').first().waitFor({ state: 'visible' });
    await page.getByRole('tab', { name: 'Tests' }).click();
    await assertLoadedPageHasNoScrollbars(page, 'Tests');
    await page.getByRole('button', { name: /connection-required/u }).click();

    const settings: ReturnType<PageGetByRoleMethodT> = page.getByRole('dialog', { name: 'VS Code workspaces' });
    await settings.waitFor({ state: 'visible' });
    await settings.getByRole('button', { name: 'Close VS Code bridge settings' }).click();

    const graphPanel: ReturnType<PageLocatorMethodT> = page.locator('.graph-pane.tests-preview');
    await graphPanel.getByText('Connect to the VS Code bridge and select the workspace containing this test flow.', { exact: true }).waitFor({ state: 'visible' });
    const reopenButton: ReturnType<GraphPanelGetByRoleMethodT> = graphPanel.getByRole('button', { name: 'Enter VS Code bridge link' });
    await reopenButton.waitFor({ state: 'visible' });
    await reopenButton.click();
    await page.getByRole('dialog', { name: 'VS Code workspaces' }).waitFor({ state: 'visible' });
    await page.getByRole('textbox', { name: 'VS Code bridge link' }).waitFor({ state: 'visible' });
  });
}

