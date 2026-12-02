import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import { page } from '../test-support.js';

interface VisualTestApplicationHooks {
  readonly getClassChain?: unknown;
  readonly tryGetModel?: unknown;
  readonly connectToVscodeBridge?: unknown;
}

interface VisualTestWindow extends Window {
  readonly __app?: VisualTestApplicationHooks;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'exposes client test hooks in the visual test build',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'Build the visual-test client with its dev-only browser hooks enabled so browser cases can inspect and control model state.' },
    ],
  },
};

export function registerTestHooksAvailableCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const hooksAvailable: boolean = await page.evaluate(areVisualHooksInstalledInBrowser);
    assert.equal(hooksAvailable, true, 'visual test hooks should be installed in the test build');
  });
}

function areVisualHooksInstalledInBrowser(): boolean {
  const appWindow: VisualTestWindow = window as VisualTestWindow;
  return typeof appWindow.__app?.getClassChain === 'function' &&
    typeof appWindow.__app.tryGetModel === 'function' &&
    typeof appWindow.__app.connectToVscodeBridge === 'function';
}
