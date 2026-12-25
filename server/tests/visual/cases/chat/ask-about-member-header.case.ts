import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualClassesFromJson } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'opens chat with the selected member and class in its heading',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Verify Ask about from a class-box member is available after connecting and carries the selected class and member into chat.' }],
  },
};

export function registerAskAboutMemberHeaderCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClassesFromJson([{
      name: 'AskHeaderClass',
      component: '',
      methods: [{ name: 'execute', overloads: [{ args: [] }] }],
      relations: [{ 
        kind: 'REF', 
        name: '', 
        target: 'AskHeaderAnchor', 
        many: false }],
    }, {
      name: 'AskHeaderAnchor',
      component: '',
      state: 'partial',
      methods: [],
      relations: [],
    }]);
    await page.reload();
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: 'mock-project',
      uri: 'file:///C:/mock-project',
      index: 0
    }]);
    try {
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      const method: Locator = page.locator('[data-class-name="AskHeaderClass"] [data-method-index="0"]');
      await method.waitFor();
      await method.click({ button: 'right' });

      const menu: Locator = page.getByRole('menu', { name: 'Class actions' });
      await menu.waitFor();
      await menu.getByRole('menuitem', { name: 'Ask about...' }).click();

      const chat: Locator = page.getByRole('complementary', { name: 'Chat panel' });
      await chat.waitFor();
      const heading: Locator = chat.getByRole('heading', { name: 'Ask about execute in AskHeaderClass' });
      await heading.waitFor();
      const askAboutMemberHeading: string = await heading.innerText();
      assert.equal(askAboutMemberHeading, 'Ask about execute in AskHeaderClass');
      const italicizedNames: Locator = heading.locator('em');
      const italicizedMemberAndClassCount: number = await italicizedNames.count();
      assert.equal(italicizedMemberAndClassCount, 2);
      const italicizedMemberName: string = await italicizedNames.nth(0).innerText();
      assert.equal(italicizedMemberName, 'execute');
      const italicizedClassName: string = await italicizedNames.nth(1).innerText();
      assert.equal(italicizedClassName, 'AskHeaderClass');
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
