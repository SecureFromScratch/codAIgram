import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { connectToBridgeViaTestHook } from '../../semantic-chat.js';
import { page, setVisualClasses } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';
import { onlyForTests } from '@codaigram/shared/class-types';


function extractedServerTestCallback034(className: string): { x: number; y: number; } {
  // UNTRUST-ALLOW-NULLISH: The DOM query can be absent when the requested class failed to render; keep that state so the visual test emits a specific missing-header failure.
  const headerElement: SVGRectElement | null = document.querySelector(`[data-class-name="${className}"] rect[joint-selector="header"]`);
  // UNTRUST-ALLOW-NULLISH: The DOM query can be absent when the requested class failed to render; keep that state so the visual test emits a specific missing-title failure.
  const titleElement: SVGTextElement | null = document.querySelector(`[data-class-name="${className}"] text[joint-selector="headerText"]`);
  if (!headerElement || !titleElement) window.logAndThrow(new Error('Expected the class name bar and title.'));
  const headerBounds: DOMRect = headerElement.getBoundingClientRect();
  const titleBounds: DOMRect = titleElement.getBoundingClientRect();
  const x: number = headerBounds.right - 5;
  if (x <= titleBounds.right) window.logAndThrow(new Error('The test class title must leave unused space in its name bar.'));
  return { x, y: headerBounds.top + headerBounds.height / 2 };
}



const CLASS_NAME: string = 'ShortName';
const CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([{
  name: CLASS_NAME,
  component: '',
  methods: [{ name: 'run', overloads: [{ args: [] }] }],
  relations: []
}]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'opens the class context menu from the empty portion of its name bar',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Verify that bridge actions remain available across the full name bar when connected.' }],
  },
};

export function registerClassNameBarContextMenuCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASSES);
    await page.reload();
    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([{
      name: 'mock-project',
      uri: 'file:///C:/mock-project',
      index: 0
    }]);
    try {
      await connectToBridgeViaTestHook(mockBridge.connectionUrl);
      const classBox: Locator = page.locator(`[data-class-name="${CLASS_NAME}"]`);
      const header: Locator = classBox.locator('rect[joint-selector="header"]');
      const title: Locator = classBox.locator('text[joint-selector="headerText"]');
      await header.waitFor();
      await title.waitFor();
      const hitPoint: { x: number; y: number } = await page.evaluate(extractedServerTestCallback034, CLASS_NAME);

      await page.mouse.click(hitPoint.x, hitPoint.y, { button: 'right' });
      const menu: Locator = page.getByRole('menu', { name: 'Class actions' });
      await menu.waitFor();
      const actualCodeOption: Locator = menu.getByRole('menuitemcheckbox', { name: 'Show actual code' });
      await actualCodeOption.waitFor();
      const actualCodeOptionStartsUnchecked: string = await actualCodeOption.getAttribute('aria-checked') ?? '';
      assert.equal(actualCodeOptionStartsUnchecked, 'false');
    } finally {
      await stopMockBridge(mockBridge.process);
      await removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
