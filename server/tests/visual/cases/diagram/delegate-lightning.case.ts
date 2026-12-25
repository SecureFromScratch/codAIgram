import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const DELEGATE_NAME: string = 'BridgeSocketFactory';
const OWNER_NAME: string = 'BridgeClient';
const CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: DELEGATE_NAME,
    component: '',
    state: 'delegate',
    methods: [{
      name: '',
      overloads: [{
        args: [{ arg: '+RET', t: 'BridgeSocket' }, { arg: 'url', t: 'string' }, { arg: 'origin', t: 'string' }]
      }],
    }],
    relations: [],
  },
  {
    name: OWNER_NAME,
    component: '',
    methods: [
      {
        name: 'connect',
        overloads: [{ args: [{ arg: 'factory', t: DELEGATE_NAME }] }] },
      {
        name: 'on',
        overloads: [{
          args: [{ arg: 'callback', t: '(value: string) => void' }]
        }] },
    ],
    relations: [],
  },
]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'marks delegates and function-typed arguments with a lightning emoji',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/25 00:00', text: 'Add a visual test: delegate names get a ⚡ suffix and arguments accepting a function type get ⚡ before the argument type.' },
    ],
  },
};

export function registerDelegateLightningCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASSES);
    await page.reload();

    const delegateHeader: Locator = page.locator(`[data-class-name="${DELEGATE_NAME}"] text[joint-selector="label"], [data-class-name="${DELEGATE_NAME}"] text[joint-selector="headerText"]`);
    await delegateHeader.waitFor();
    const delegateHeaderText: string = await delegateHeader.textContent() ?? '';
    const lightningEmojiPattern: RegExp = /⚡/u;
    assert.match(delegateHeaderText, lightningEmojiPattern);

    await page.locator(`[data-class-name="${OWNER_NAME}"] [data-method-tooltip*="factory:"]`).hover();
    const tooltip: Locator = page.getByRole('tooltip');
    await tooltip.waitFor();
    const delegateArgumentTypeText: string = await tooltip.locator('.tooltip-type').textContent() ?? '';
    assert.equal(delegateArgumentTypeText, '⚡BridgeSocketFactory');
    await page.locator(`[data-class-name="${OWNER_NAME}"] [data-method-tooltip*="callback:"]`).hover();
    const functionArgumentTypeText: string = await tooltip.locator('.tooltip-type').textContent() ?? '';
    assert.equal(functionArgumentTypeText, '⚡(value: string) => void');
  });
}
