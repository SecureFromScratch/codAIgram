import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import * as connectorSupport from './connector-port-distribution.support.js';

interface ConnectorPathGeometry {
  readonly length: number;
  readonly directDistance: number;
}

function measureConnectorPath(element: Element): ConnectorPathGeometry {
  const path: SVGPathElement = element as SVGPathElement;
  const start: DOMPoint = path.getPointAtLength(0);
  const end: DOMPoint = path.getPointAtLength(path.getTotalLength());
  return {
    length: path.getTotalLength(),
    directDistance: Math.abs(end.x - start.x) + Math.abs(end.y - start.y),
  };
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps unobstructed connectors short and every connector inside the canvas top',
  testType: 'playwright',
  prompt: {
    availability: 'unavailable',
    reason: 'This pre-existing visual routing scenario was separated from a combined test module.',
    history: [],
  },
}

export function registerUnobstructedConnectorLayoutCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(connectorSupport.CONNECTED_CLASSES);
    await page.reload();
    const connector: Locator = page.locator(`.joint-link[data-source-class="${connectorSupport.SOURCE_CLASS_NAME}"][data-target-class="${connectorSupport.FIRST_TARGET_NAME}"] path[joint-selector="line"]`);
    await connector.waitFor();
    const geometry: ConnectorPathGeometry = await connector.evaluate(measureConnectorPath);
    const connectorGeometry: string = JSON.stringify(geometry);
    const shortRouteFailureMessage: string = `An unobstructed connector should take a short route: ${connectorGeometry}.`;
    assert.ok(geometry.length <= geometry.directDistance + 20, shortRouteFailureMessage);
    const topmost: number = await page.locator('.joint-link path[joint-selector="line"]').evaluateAll((elements: Element[]) => Math.min(...elements.map((element: Element) : number => (element as SVGGraphicsElement).getBBox().y)));
    const connectorCanvasFailureMessage: string = `Connectors must remain inside the canvas: top is ${topmost}.`;
    assert.ok(topmost >= 0, connectorCanvasFailureMessage);
    const labelsAboveCanvas: boolean = await page.locator('.joint-link .label').evaluateAll((labels: Element[]): boolean => labels.some((label: Element): boolean => {
      const svgTop: number = label.closest('svg')?.getBoundingClientRect().top ?? Number.NEGATIVE_INFINITY;
      return label.getBoundingClientRect().top < svgTop;
    }));
    assert.equal(labelsAboveCanvas, false, 'Connector labels must remain inside the canvas.');
  
  });
}
