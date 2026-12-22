import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const SOURCE_CLASS_NAME: string = 'ConnectorHoverSource';
const TARGET_CLASS_NAME: string = 'ConnectorHoverTarget';
const CONNECTED_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: SOURCE_CLASS_NAME,
    component: '',
    methods: [{ name: 'send', overloads: [{ args: [] }] }],
    relations: [{ 
      kind: 'REF', 
      name: 'target', 
      target: TARGET_CLASS_NAME, 
      many: false }],
  },
  {
    name: TARGET_CLASS_NAME,
    component: '',
    methods: [{ name: 'receive', overloads: [{ args: [] }] }],
    relations: [],
  },
]);

interface ConnectorAppearance {
  readonly strokeWidth: number;
  readonly strokeColor: string;
  readonly animationName: string;
  readonly strokeDashOffset: number;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'emphasizes and animates connectors while hovering over a connected class',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/07 00:00', text: 'When hovering over a classbox with connectors, emphasize the connector graphics and show a river-flow animation from the connector origin to its target. Moving away from the classbox must stop both the emphasis and animation.', }],
  },
};

export function registerConnectorHoverFlowCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CONNECTED_CLASSES);
    await page.reload();

    const sourceClassBox: Locator = page.locator(`[data-class-name="${SOURCE_CLASS_NAME}"]`);
    const targetClassBox: Locator = page.locator(`[data-class-name="${TARGET_CLASS_NAME}"]`);
    const connector: Locator = page.locator('.joint-link path[joint-selector="line"]');
    await sourceClassBox.waitFor();
    await targetClassBox.waitFor();
    const connectorCount: number = await connector.count();
    assert.equal(connectorCount, 1, 'The fixture should render one connector from the source class to the target class.');
    const initialAppearance: ConnectorAppearance = await connector.evaluate(readConnectorAppearance);

    await sourceClassBox.hover();
    await page.waitForTimeout(150);
    const hoveredAppearance: ConnectorAppearance = await connector.evaluate(readConnectorAppearance);
    const connectorIsEmphasized: boolean = hoveredAppearance.strokeWidth > initialAppearance.strokeWidth || colorBrightness(hoveredAppearance.strokeColor) < colorBrightness(initialAppearance.strokeColor);
    assert.equal(connectorIsEmphasized, true, 'Hovering the connected class should make its connector wider or darker.');

    const animationIsActive: boolean = hoveredAppearance.animationName !== 'none';
    assert.equal(animationIsActive, true, 'Hovering the connected class should start the connector flow animation.');
    await page.waitForTimeout(120);
    const laterHoveredAppearance: ConnectorAppearance = await connector.evaluate(readConnectorAppearance);
    const flowMovesFromOriginToTarget: boolean = laterHoveredAppearance.strokeDashOffset < hoveredAppearance.strokeDashOffset;
    assert.equal(flowMovesFromOriginToTarget, true, 'The connector dash flow should move from its source toward its target.');

    await page.getByRole('heading', { name: 'Diagram canvas' }).hover();
    await page.waitForTimeout(100);
    const departedAppearance: ConnectorAppearance = await connector.evaluate(readConnectorAppearance);
    assert.equal(departedAppearance.strokeWidth, initialAppearance.strokeWidth, 'Moving away should restore the connector width.');
    assert.equal(departedAppearance.strokeColor, initialAppearance.strokeColor, 'Moving away should restore the connector color.');
    assert.equal(departedAppearance.animationName, 'none', 'Moving away should stop the connector flow animation.');
  });
}

function readConnectorAppearance(element: SVGElement): ConnectorAppearance {
  const appearance: CSSStyleDeclaration = getComputedStyle(element);
  return {
    strokeWidth: Number.parseFloat(appearance.strokeWidth),
    strokeColor: appearance.stroke,
    animationName: appearance.animationName,
    strokeDashOffset: Number.parseFloat(appearance.strokeDashoffset),
  };
}

function colorBrightness(color: string): number {
  // UNTRUST-ALLOW-NULLISH: An unexpected nonnumeric CSS color has no matching channels; preserving the null result lets this visual assertion use an unmistakable failure brightness.
  const colorChannels: RegExpMatchArray | null = color.match(/[\d.]+/gu);
  if (!colorChannels) return Number.POSITIVE_INFINITY;
  const red: number = Number(colorChannels[0]);
  const green: number = Number(colorChannels[1]);
  const blue: number = Number(colorChannels[2]);
  return red + green + blue;
}
