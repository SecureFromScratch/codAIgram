import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import type { Locator } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import { page, setVisualClasses } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';
import { onlyForTests } from '@codaigram/shared/class-types';
import { Filepath } from '@codaigram/shared/file-and-path';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows each class source file and modification date when hovering its name',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/15 23:42', text: 'add a visual test for every modified class - modification date and file the class is defined in appear in tooltip when hovering classname (if thi requires a server api change and stored data change - do those first and modify server tests accordingly)' },
    ],
  },
};

const CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  { 
    name: 'Alpha',
    component: '', 
    methods: [{ name: 'work', overloads: [{ args: [] }] }], 
    relations: [],  
    sourceFile: 'src/alpha.ts', 
    modifiedAt: '2026-11-15T09:35:00.000Z' 
  },
  { 
    name: 'Beta',
    component: '', 
    methods: [{ name: 'run', overloads: [{ args: [] }] }], 
    relations: [],  
    sourceFile: 'src/beta.ts', 
    modifiedAt: '2026-11-14T12:00:00.000Z' 
  },
  { 
    name: 'Gamma',
    component: '', 
    methods: [], 
    relations: [], 
    state: 'partial', 
    sourceFile: 'src/gamma.ts', 
    modifiedAt: '2026-11-13T08:15:00.000Z' 
  },
  {
    name: 'SharedType',
    component: '',
    methods: [{
      name: 'source',
      overloads: [{ args: [{ arg: '+RO', t: 'string' }] }] }],
    relations: [],
    sourceFile: 'src/shared-type.ts',
    modifiedAt: '2026-11-12T08:15:00.000Z',
  },
]);

const SHARED_TYPE_ROOT: string = resolve('codAIgram-bridge/tests/mock-get-code-project-one');
const ACTUAL_SOURCE: string = 'class SharedType {\n    public readonly source: string = "one";\n}';

interface TestBridgeHooks {
  readonly connectToVscodeBridge?: (url: string) => Promise<void>;
}

interface TestBridgeWindow extends Window {
  readonly __app?: TestBridgeHooks;
}

export function registerClassSourceCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASSES);
    await page.reload();
    const classSourceChecks: Promise<void> = CLASSES.reduce<Promise<void>>(
      async (previous: Promise<void>, item: ClassDetailsT) : Promise<void> => {
      await previous;
      await checkClassSource(item);
      },
      Promise.resolve(),
    );
    await classSourceChecks;

    const sharedTypeName: Locator = page.locator('[data-class-name="SharedType"] text[joint-selector="headerText"]');
    await sharedTypeName.click({ button: 'right' });
    const classMenu: Locator = page.getByRole('menu', { name: 'Class actions' });
    await classMenu.waitFor();
    const actualCodeOptionBeforeOpeningContextMenu: number = await classMenu.getByRole('menuitemcheckbox', { name: 'Show actual code' }).count();
    assert.equal(actualCodeOptionBeforeOpeningContextMenu, 0);
    await classMenu.getByRole('menuitem', { name: 'Show class' }).waitFor();

    const mock: RunningMockBridge = await startMockBridgeWithFolders([
      {
        name: 'mock-get-code-project-one',
        uri: pathToFileURL(SHARED_TYPE_ROOT).href,
        index: 0 },
    ], 0, [], [{
      projectName: 'mock-project',
      expectedWorkFolders: [SHARED_TYPE_ROOT.replace(/\\/g, '/')],
      filepath: 'src/shared-type.ts',
      typeName: 'SharedType',
      code: ACTUAL_SOURCE,
    }]);
    try {
      await page.evaluate(connectToBridgeInBrowser, mock.connectionUrl);
      await page.waitForFunction(() => (window as Window & { __app?: { isVscodeBridgeConnected?: () => boolean } }).__app?.isVscodeBridgeConnected?.() === true);
      await sharedTypeName.click({ button: 'right' });
      await page.getByRole('menu', { name: 'Class actions' })
        .getByRole('menuitemcheckbox', { name: 'Show actual code' }).click();
      await page.mouse.move(0, 0);
      await sharedTypeName.hover();
      const tooltip: Locator = page.getByRole('tooltip');
      await tooltip.locator('pre.actual-code-snippet').waitFor();
      const actualCodeTooltipSeparatorCount: number = await tooltip.locator('hr').count();
      assert.equal(actualCodeTooltipSeparatorCount, 1);
      const actualCodeTooltipSourceText: string = await tooltip.locator('pre.actual-code-snippet').textContent() ?? '';
      assert.equal(actualCodeTooltipSourceText, ACTUAL_SOURCE);
    } finally {
      await page.reload();
      await stopMockBridge(mock.process);
      removeMockBridgeConfig(mock.configPath);
    }

  });
}

async function checkClassSource(item: ClassDetailsT): Promise<void> {
  const className: string = item.name.exposeUnchecked();
  const name: Locator = page.locator(`[data-class-name="${className}"] text[joint-selector="headerText"], [data-class-name="${className}"] text[joint-selector="label"]`);
  await name.hover();
  const tooltip: Locator = page.getByRole('tooltip');
  await tooltip.waitFor();
  const text: string = await tooltip.innerText();
  const tooltipIncludesClassName: boolean = text.includes(className);
  assert.ok(tooltipIncludesClassName);
  const tooltipIncludesSourceFile: boolean = item.sourceFile instanceof Filepath && text.includes(item.sourceFile.exposeUnchecked());
  assert.ok(tooltipIncludesSourceFile);
  const tooltipIncludesModificationDate: boolean = item.modifiedAt ? text.includes(item.modifiedAt.exposeUnchecked()) : false;
  assert.ok(tooltipIncludesModificationDate);
  const tooltipSeparatorCountWithoutActualCode: number = await tooltip.locator('hr').count();
  assert.equal(tooltipSeparatorCountWithoutActualCode, 0);
}

async function connectToBridgeInBrowser(connectionUrl: string): Promise<void> {
  const app: TestBridgeHooks | undefined = (window as TestBridgeWindow).__app;
  const connect: ((url: string) => Promise<void>) | undefined = app?.connectToVscodeBridge;
  if (!connect) window.logAndThrow(new Error('The development bridge connection hook is unavailable.'));
  await connect(connectionUrl);
}
