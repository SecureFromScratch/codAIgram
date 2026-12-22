import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import { page, setVisualClasses } from '../../test-support.js';
import { logVisualEvent } from '../../logging.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge, type RunningMockBridge } from '../../support/mock-bridge.js';
import { onlyForTests } from '@codaigram/shared/class-types';


async function extractedServerTestCallback023(connectionUrl: string): Promise<void> {
      const app: { connectToVscodeBridge?: (url: string) => Promise<void> } | undefined =
        (window as Window & {
          __app?: { connectToVscodeBridge?: (url: string) => Promise<void> } }).__app;
      const connect: ((url: string) => Promise<void>) | undefined = app?.connectToVscodeBridge;
      if (!connect) window.logAndThrow(new Error('The development bridge connection hook is unavailable.'));
      await connect(connectionUrl);
    }


export interface ActualCodeFixture {
  readonly bridge: RunningMockBridge;
  readonly className: Locator;
  readonly tooltip: Locator;
  readonly codeBlock: Locator;
}

export const CLASS_NAME: string = 'ScrollableSource';
export const SOURCE_FILE: string = 'src/scrollable-source.ts';
const WORKSPACE_ROOT: string = resolve('codAIgram-bridge/tests/mock-get-code-project-one');
const CLASS: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
  name: CLASS_NAME,
  component: '',
  methods: [{ name: 'run', overloads: [{ args: [] }] }],
  relations: [],
  sourceFile: SOURCE_FILE,
});

export const SHORT_SOURCE: string = 'class ScrollableSource {\n  run(): void {}\n}';
export const LONG_SOURCE: string = [
  'class ScrollableSource {',
  ...Array.from({ length: 100 }, (_: unknown, index: number) : string => `  run${String(index)}(): void {}`),
  '}',
].join('\n');

export async function showActualCode(source: string): Promise<ActualCodeFixture> {
  await setVisualClasses([CLASS]);
  await page.reload();
  const bridge: RunningMockBridge = await startMockBridgeWithFolders([
    {
      name: 'mock-get-code-project-one',
      uri: pathToFileURL(WORKSPACE_ROOT).href,
      index: 0 },
  ], 0, [], [{
    projectName: 'mock-project',
    expectedWorkFolders: [WORKSPACE_ROOT.replace(/\\/g, '/')],
    filepath: SOURCE_FILE,
    typeName: CLASS_NAME,
    code: source,
  }]);
  const className: Locator = page.locator(`[data-class-name="${CLASS_NAME}"] text[joint-selector="headerText"], [data-class-name="${CLASS_NAME}"] text[joint-selector="label"]`);
  try {
    await page.evaluate(extractedServerTestCallback023, bridge.connectionUrl);
    await page.waitForFunction(() => (window as Window & { __app?: { isVscodeBridgeConnected?: () => boolean } }).__app?.isVscodeBridgeConnected?.() === true);
    await className.waitFor();
    await className.click({ button: 'right' });
    const showCodeOption: Locator = page.getByRole('menu', { name: 'Class actions' })
      .getByRole('menuitemcheckbox', { name: 'Show actual code' });
    await showCodeOption.click();
    const showActualCodeOptionIsEnabled: string = await showCodeOption.getAttribute('aria-checked') ?? '';
    assert.equal(showActualCodeOptionIsEnabled, 'true');
    await page.mouse.move(2, 2);
    await className.hover();
    const tooltip: Locator = page.getByRole('tooltip');
    const codeBlock: Locator = tooltip.locator('pre.actual-code-snippet');
    await codeBlock.waitFor();
    await page.waitForFunction((expectedSource: string) => document.querySelector('pre.actual-code-snippet')?.textContent === expectedSource, source);
    return { bridge, className, tooltip, codeBlock };
  } catch (error: unknown) {
    console.error(error);
    logVisualEvent('ERROR', error instanceof Error ? error.stack ?? error.message : String(error));
    await page.reload();
    await stopMockBridge(bridge.process);
    removeMockBridgeConfig(bridge.configPath);
    // UNTRUST-ALLOW-UNLOGGED-THROW: The caught setup error was logged before cleanup; rethrow it unchanged so Node's test runner reports the original failure and stack trace.
    throw error;
  }
}

export async function cleanupActualCode(bridge: RunningMockBridge): Promise<void> {
  await page.reload();
  await stopMockBridge(bridge.process);
  removeMockBridgeConfig(bridge.configPath);
}
