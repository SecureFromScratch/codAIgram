import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ClassDetails } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses, VISUAL_CLASSES } from '../../test-support.js';
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from '../../support/mock-bridge.js';
import type { ActualCodeEdgeBounds, ActualCodeTooltipBounds } from '../../support/visual-test-types.js';

function extractedServerTestCallback029(element: HTMLElement): ActualCodeEdgeBounds {
            const rectangle: DOMRect = element.getBoundingClientRect();
            return {
              top: rectangle.top,
              bottom: rectangle.bottom,
              viewportHeight: window.innerHeight,
              scrollHeight: element.scrollHeight,
              clientHeight: element.clientHeight,
            };
          }

function extractedServerTestCallback030(element: HTMLElement): ActualCodeTooltipBounds {
          const rectangle: DOMRect = element.getBoundingClientRect();
          // UNTRUST-ALLOW-NULLISH: The tooltip can lack its expected graph-panel ancestor; preserve null so the following test assertion identifies this layout failure.
          const panel: Element | null = element.closest('.graph-pane');
          if (!panel) window.logAndThrow(new Error('Expected the tooltip to be inside the graph panel.'));
          const panelBounds: DOMRect = panel.getBoundingClientRect();
          return {
            top: rectangle.top,
            bottom: rectangle.bottom,
            viewportHeight: window.innerHeight,
            panelTop: panelBounds.top,
            panelBottom: panelBounds.bottom,
            scrollHeight: element.scrollHeight,
            clientHeight: element.clientHeight,
            text: element.innerText,
          };
        }

function extractedServerTestCallback031(element: HTMLElement): void {
          // UNTRUST-ALLOW-NULLISH: The DOM query can be absent if the fixture failed to render its class; preserve that result so the test reports the missing diagram node.
          const classBox: Element | null = element.querySelector('[data-class-name="ClassDiagram"]');
          if (!classBox) window.logAndThrow(new Error('Expected the ClassDiagram classbox.'));
          const boxBounds: DOMRect = classBox.getBoundingClientRect();
          const panelBounds: DOMRect = element.getBoundingClientRect();
          element.scrollTop += boxBounds.bottom - panelBounds.bottom + 2;
        }

async function extractedServerTestCallback032(connectionUrl: string): Promise<void> {
          const app: { connectToVscodeBridge?: (url: string) => Promise<void> } | undefined =
            (window as Window & {
              __app?: { connectToVscodeBridge?: (url: string) => Promise<void> } }).__app;
          const connect: ((url: string) => Promise<void>) | undefined = app?.connectToVscodeBridge;
          if (!connect) window.logAndThrow(new Error('The development bridge connection hook is unavailable.'));
          await connect(connectionUrl);
        }



const CLASS_NAME: string = 'ClassDiagram';
const SOURCE_FILE: string = 'src/class-diagram.ts';
const WORKSPACE_ROOT: string = resolve('codAIgram-bridge/tests/mock-get-code-project-one');
const ACTUAL_SOURCE: string = [
  'class ClassDiagram {',
  '  addClass(name: string): void {',
  '    console.log(name);',
  '  }',
  '}',
].join('\n');
const CLASSES: readonly ClassDetails[] = VISUAL_CLASSES.map(withClassSourceMetadata);

function withClassSourceMetadata(item: ClassDetails): ClassDetails {
  if (item.name !== CLASS_NAME) return item;
  const updated: ClassDetails = {
    name: item.name,
    methods: item.methods,
    relations: item.relations,
    sourceFile: SOURCE_FILE,
    modifiedAt: '2026/11/26T09:35:00.000Z',
  };
  if (item.usage) updated.usage = item.usage;
  if (item.state) updated.state = item.state;
  if (item.aliasType !== undefined) updated.aliasType = item.aliasType;
  return updated;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps the actual code tooltip visible when its classbox is at the bottom of the screen',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/26 00:00', text: 'Enable Show actual code, hover a classbox at the bottom of the screen, and verify the code tooltip is positioned without clipping its content.' },
    ],
  },
};

export function registerClassSourceAtBottomCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await page.setViewportSize({ width: 1600, height: 440 });
    try {
      await setVisualClasses(CLASSES);
      await page.reload();
      const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([
        {
          name: 'mock-get-code-project-one',
          uri: pathToFileURL(WORKSPACE_ROOT).href,
          index: 0 },
      ], 0, [], [{
        projectName: 'mock-project',
        expectedWorkFolders: [WORKSPACE_ROOT.replace(/\\/g, '/')],
        filepath: SOURCE_FILE,
        typeName: CLASS_NAME,
        code: ACTUAL_SOURCE,
      }]);
      try {
        await page.evaluate(extractedServerTestCallback032, mockBridge.connectionUrl);
        await page.waitForFunction(() => (window as Window & { __app?: { isVscodeBridgeConnected?: () => boolean } }).__app?.isVscodeBridgeConnected?.() === true);

        const canvas: Locator = page.locator('.canvas');
        const box: Locator = page.locator(`[data-class-name="${CLASS_NAME}"]`);
        await box.waitFor();
        await box.locator('text[joint-selector="headerText"], text[joint-selector="label"]').click({ button: 'right' });
        const showActualCode: Locator = page.getByRole('menu', { name: 'Class actions' })
          .getByRole('menuitemcheckbox', { name: 'Show actual code' });
                const assertionValue1: unknown = await showActualCode.getAttribute('aria-checked');
assert.equal(assertionValue1, 'false');
        await showActualCode.click();
                const assertionValue2: unknown = await showActualCode.getAttribute('aria-checked');
assert.equal(assertionValue2, 'true');

        await canvas.evaluate(extractedServerTestCallback031);

        const className: Locator = box.locator('text[joint-selector="headerText"], text[joint-selector="label"]');
        await page.mouse.move(2, 2);
        await className.hover();
        const tooltip: Locator = page.getByRole('tooltip');
        const codeBlock: Locator = tooltip.locator('pre.actual-code-snippet');
        await codeBlock.waitFor();
                const assertionValue3: unknown = await codeBlock.textContent();
assert.equal(assertionValue3, ACTUAL_SOURCE);
        const bounds: ActualCodeTooltipBounds = await tooltip.evaluate(extractedServerTestCallback030);
                const assertionValue4: unknown = bounds.text.includes(CLASS_NAME) && bounds.text.includes(SOURCE_FILE);
assert.ok(assertionValue4);
                const assertionValue5: unknown = bounds.top >= bounds.panelTop;
assert.ok(assertionValue5, 'tooltip starts inside the graph panel');
                const assertionValue6: unknown = bounds.bottom <= bounds.panelBottom;
assert.ok(assertionValue6, 'tooltip ends inside the graph panel');
                const assertionValue7: unknown = bounds.top >= 0 && bounds.bottom <= bounds.viewportHeight;
assert.ok(assertionValue7, 'tooltip fits inside the screen');
                const assertionValue8: unknown = bounds.scrollHeight <= bounds.clientHeight + 1;
assert.ok(assertionValue8, 'tooltip content is not clipped');
        const codeBounds: ActualCodeEdgeBounds =
          await codeBlock.evaluate(extractedServerTestCallback029);
                const assertionValue9: unknown = codeBounds.top >= 0 && codeBounds.bottom <= codeBounds.viewportHeight;
assert.ok(assertionValue9, 'actual code is visible inside the screen');
                const assertionValue10: unknown = codeBounds.scrollHeight <= codeBounds.clientHeight + 1;
assert.ok(assertionValue10, 'actual code is not clipped');
      } finally {
        await page.reload();
        await stopMockBridge(mockBridge.process);
        removeMockBridgeConfig(mockBridge.configPath);
      }
    } finally {
      await page.setViewportSize({ width: 1600, height: 1000 });
      await page.locator('.canvas').evaluate((element: HTMLElement) => { element.scrollTop = 0; });
      await page.mouse.move(2, 2);
    }
  });
}
