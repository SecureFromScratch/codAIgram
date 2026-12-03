import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import type { Locator } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ClassDetails } from '../../../../dist/memory-repository.js';
import { page, setVisualClasses } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';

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

const CLASSES: readonly ClassDetails[] = [
  { 
    name: 'Alpha', 
    methods: [{ name: 'work', overloads: [[]] }], 
    relations: [],  
    sourceFile: 'src/alpha.ts', 
    modifiedAt: '2026-11-15T09:35:00.000Z' 
  },
  { 
    name: 'Beta', 
    methods: [{ name: 'run', overloads: [[]] }], 
    relations: [],  
    sourceFile: 'src/beta.ts', 
    modifiedAt: '2026-11-14T12:00:00.000Z' 
  },
  { 
    name: 'Gamma', 
    methods: [], 
    relations: [], 
    state: 'partial', 
    sourceFile: 'src/gamma.ts', 
    modifiedAt: '2026-11-13T08:15:00.000Z' 
  },
  {
    name: 'SharedType',
    methods: [{
      name: 'source',
      overloads: [[{ arg: '+RO', t: 'string' }]] }],
    relations: [],
    sourceFile: 'src/shared-type.ts',
    modifiedAt: '2026-11-12T08:15:00.000Z',
  },
];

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
      async (previous: Promise<void>, item: ClassDetails) : Promise<void> => {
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
        const assertionValue1: unknown = await classMenu.getByRole('menuitemcheckbox', { name: 'Show actual code' }).count();
assert.equal(assertionValue1, 0);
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
            const assertionValue2: unknown = await tooltip.locator('hr').count();
assert.equal(assertionValue2, 1);
            const assertionValue3: unknown = await tooltip.locator('pre.actual-code-snippet').textContent();
assert.equal(assertionValue3, ACTUAL_SOURCE);
    } finally {
      await page.reload();
      await stopMockBridge(mock.process);
      removeMockBridgeConfig(mock.configPath);
    }

  });
}

async function checkClassSource(item: ClassDetails): Promise<void> {
  const name: Locator = page.locator(`[data-class-name="${item.name}"] text[joint-selector="headerText"], [data-class-name="${item.name}"] text[joint-selector="label"]`);
  await name.hover();
  const tooltip: Locator = page.getByRole('tooltip');
  await tooltip.waitFor();
  const text: string = await tooltip.innerText();
    const assertionValue4: unknown = text.includes(item.name);
assert.ok(assertionValue4);
    const assertionValue5: unknown = item.sourceFile && text.includes(item.sourceFile);
assert.ok(assertionValue5);
    const assertionValue6: unknown = item.modifiedAt && text.includes(item.modifiedAt);
assert.ok(assertionValue6);
    const assertionValue7: unknown = await tooltip.locator('hr').count();
assert.equal(assertionValue7, 0);
}

async function connectToBridgeInBrowser(connectionUrl: string): Promise<void> {
  const app: TestBridgeHooks | undefined = (window as TestBridgeWindow).__app;
  const connect: ((url: string) => Promise<void>) | undefined = app?.connectToVscodeBridge;
  if (!connect) window.logAndThrow(new Error('The development bridge connection hook is unavailable.'));
  await connect(connectionUrl);
}
