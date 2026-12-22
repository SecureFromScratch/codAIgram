import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import { page, setVisualClasses } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';
import { onlyForTests } from '@codaigram/shared/class-types';


async function openActualCodeContextMenu(name: Locator): Promise<Locator> {
  await name.click({ button: 'right' });
  const menu: Locator = page.getByRole('menu', { name: 'Class actions' });
  await menu.waitFor();
  return menu.getByRole('menuitemcheckbox', { name: 'Show actual code' });
}

async function extractedServerTestCallback035(connectionUrl: string): Promise<void> {
  const app: { connectToVscodeBridge?: (url: string) => Promise<void> } | undefined =
          (window as Window & {
            __app?: { connectToVscodeBridge?: (url: string) => Promise<void> } }).__app;
  const connect: ((url: string) => Promise<void>) | undefined = app?.connectToVscodeBridge;
  if (!connect) window.logAndThrow(new Error('The development bridge connection hook is unavailable.'));
  await connect(connectionUrl);
}



export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shares the Show actual code setting across classboxes',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/26 00:00', text: 'Verify that Show actual code is shared across classboxes and controls each class source tooltip.' },
    ],
  },
};

const CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: 'CodeAlpha',
    component: '',
    methods: [{ name: 'alpha', overloads: [{ args: [] }] }],
    relations: [],
    sourceFile: 'src/code-alpha.ts' },
  {
    name: 'CodeBeta',
    component: '',
    methods: [{ name: 'beta', overloads: [{ args: [] }] }],
    relations: [],
    sourceFile: 'src/code-beta.ts' },
]);
const WORKSPACE_ROOT: string = resolve('codAIgram-bridge/tests/mock-get-code-project-one');
const CODE_ALPHA: string = 'class CodeAlpha { alpha(): void {} }';
const CODE_BETA: string = 'class CodeBeta { beta(): void {} }';

export function registerClassNameContextMenuToggleActualCodeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASSES);
    await page.reload();
    const mock: RunningMockBridge = await startMockBridgeWithFolders([
      {
        name: 'mock-get-code-project-one',
        uri: pathToFileURL(WORKSPACE_ROOT).href,
        index: 0 },
    ], 0, [], [
      {
        projectName: 'mock-project',
        expectedWorkFolders: [WORKSPACE_ROOT.replace(/\\/g, '/')],
        filepath: 'src/code-alpha.ts',
        typeName: 'CodeAlpha',
        code: CODE_ALPHA },
      {
        projectName: 'mock-project',
        expectedWorkFolders: [WORKSPACE_ROOT.replace(/\\/g, '/')],
        filepath: 'src/code-beta.ts',
        typeName: 'CodeBeta',
        code: CODE_BETA },
    ]);
    try {
      await page.evaluate(extractedServerTestCallback035, mock.connectionUrl);
      await page.waitForFunction(() => (window as Window & { __app?: { isVscodeBridgeConnected?: () => boolean } }).__app?.isVscodeBridgeConnected?.() === true);

      const alphaName: Locator = page.locator('[data-class-name="CodeAlpha"] text[joint-selector="headerText"]');
      const betaName: Locator = page.locator('[data-class-name="CodeBeta"] text[joint-selector="headerText"]');
      await alphaName.waitFor();
      await betaName.waitFor();
      const alphaOption: Locator = await openActualCodeContextMenu(alphaName);
      const alphaActualCodeStartsUnchecked: string = await alphaOption.getAttribute('aria-checked') ?? '';
      assert.equal(alphaActualCodeStartsUnchecked, 'false');
      await alphaOption.click();
      const alphaActualCodeIsEnabled: string = await alphaOption.getAttribute('aria-checked') ?? '';
      assert.equal(alphaActualCodeIsEnabled, 'true');

      const betaOption: Locator = await openActualCodeContextMenu(betaName);
      const betaActualCodeIsEnabled: string = await betaOption.getAttribute('aria-checked') ?? '';
      assert.equal(betaActualCodeIsEnabled, 'true');
      await betaName.hover();
      const betaTooltip: Locator = page.getByRole('tooltip');
      await betaTooltip.locator('pre.actual-code-snippet').waitFor();
      const betaTooltipCodeSnippet: string = await betaTooltip.locator('pre.actual-code-snippet').textContent() ?? '';
      assert.equal(betaTooltipCodeSnippet, CODE_BETA);

      await betaOption.click();
      const betaActualCodeIsDisabled: string = await betaOption.getAttribute('aria-checked') ?? '';
      assert.equal(betaActualCodeIsDisabled, 'false');
      await alphaName.hover();
      const alphaTooltip: Locator = page.getByRole('tooltip');
      await alphaTooltip.waitFor();
      const alphaTooltipCodeSnippetCount: number = await alphaTooltip.locator('pre.actual-code-snippet').count();
      assert.equal(alphaTooltipCodeSnippetCount, 0);
      const alphaTooltipSeparatorCount: number = await alphaTooltip.locator('hr').count();
      assert.equal(alphaTooltipSeparatorCount, 0);

      const alphaOptionAfterToggle: Locator = await openActualCodeContextMenu(alphaName);
      const alphaActualCodeIsDisabledAfterSecondToggle: string = await alphaOptionAfterToggle.getAttribute('aria-checked') ?? '';
      assert.equal(alphaActualCodeIsDisabledAfterSecondToggle, 'false');
    } finally {
      await page.reload();
      await stopMockBridge(mock.process);
      removeMockBridgeConfig(mock.configPath);
    }
  });
}
