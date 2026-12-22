import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualClasses } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const OWNER_CLASS: string = 'JsonCodeToggleOwner';
const ANCHOR_CLASS: string = 'JsonCodeToggleAnchor';
const CLASS_DETAILS: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: OWNER_CLASS,
    component: '',
    sourceFile: 'src/json-code-toggle-owner.ts',
    methods: [{
      name: 'title',
      overloads: [{ args: [{ arg: '+RO', t: 'string' }] }]
    }],
    relations: [{ 
      kind: 'REF', 
      name: 'anchor', 
      target: ANCHOR_CLASS, 
      many: false }],
  },
  {
    name: ANCHOR_CLASS,
    component: '',
    state: 'partial',
    methods: [],
    relations: [],
  },
]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps Show as JSON and Show actual code mutually exclusive',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/08 00:00', text: 'Add a visual test: when connected to the bridge, enabling Show as JSON disables Show actual code; enabling Show actual code disables Show as JSON; toggling Show actual code off leaves both options off.', }],
  },
};

export function registerShowJsonActualCodeToggleCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASS_DETAILS);
    await page.reload();
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: 'mock-project',
      uri: 'file:///C:/mock-project',
      index: 0,
    }]);
    try {
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      const className: Locator = page.locator(`[data-class-name="${OWNER_CLASS}"] text[joint-selector="headerText"]`);
      await className.waitFor();
      await className.click({ button: 'right' });
      const menu: Locator = page.getByRole('menu', { name: 'Class actions' });
      await menu.waitFor();
      const jsonOption: Locator = menu.getByRole('menuitemcheckbox', { name: 'Show as JSON' });
      const actualCodeOption: Locator = menu.getByRole('menuitemcheckbox', { name: 'Show actual code' });
      await actualCodeOption.waitFor();

      await jsonOption.click();
      const jsonIsEnabledBeforeActualCode: string = await jsonOption.getAttribute('aria-checked') ?? '';
      assert.equal(jsonIsEnabledBeforeActualCode, 'true');
      await actualCodeOption.click();
      const actualCodeIsEnabled: string = await actualCodeOption.getAttribute('aria-checked') ?? '';
      const jsonIsDisabled: string = await jsonOption.getAttribute('aria-checked') ?? '';
      assert.equal(actualCodeIsEnabled, 'true');
      assert.equal(jsonIsDisabled, 'false');

      await actualCodeOption.click();
      const actualCodeIsDisabled: string = await actualCodeOption.getAttribute('aria-checked') ?? '';
      const jsonRemainsDisabled: string = await jsonOption.getAttribute('aria-checked') ?? '';
      assert.equal(actualCodeIsDisabled, 'false');
      assert.equal(jsonRemainsDisabled, 'false');
    } finally {
      await page.reload();
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
