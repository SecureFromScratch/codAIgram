import type { Page } from 'playwright';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualTests } from '../../test-support.js';
import { assertLoadedPageHasNoScrollbars } from '../../semantic-page.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';
type PageGetByRoleMethodT = Page['getByRole'];


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'explains when a selected test flow file cannot be found',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'When the selected test declares a generated flow path but the bridge cannot find that file in the chosen workspace, show a clear status to the user.' },
    ],
  },
};

export function registerMissingTestFlowCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: 'mock-project',
      uri: 'file:///C:/mock-project',
      index: 0,
    }]);
    try {
      await setVisualTests([{
        group: 'diagram',
        name: 'missing-flow',
        description: 'has a generated flow path',
        prompt: 'Missing flow fixture.',
        sourceFile: {
            workspaceFolder: 'mock-project',
            path: 'cases/missing-flow.case.ts'
          },
        modifiedAt: '2026-11-29T00:00:00.000Z',
        flowFile: {
            workspaceFolder: 'mock-project',
            path: 'cases/missing-flow.case.flow.json'
          },
      }]);
      await page.reload();
      await page.locator('.canvas').first().waitFor({ state: 'visible' });
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      await page.getByRole('tab', { name: 'Tests' }).click();
      await assertLoadedPageHasNoScrollbars(page, 'Tests');
      await page.getByRole('button', { name: /missing-flow/u }).click();

      const failure: ReturnType<PageGetByRoleMethodT> = page.getByRole('alert');
      await failure.waitFor({ state: 'visible' });
      const missingFlowErrorText: string | null = await failure.textContent();
      assert.equal(missingFlowErrorText, 'Generated flow file was not found in the selected workspace.');
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}

