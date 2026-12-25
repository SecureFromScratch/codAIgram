import type { OptionalBrowserBoundsT } from '../../support/browser-bounds.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import * as connectorSupport from './connector-port-distribution.support.js';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'distributes connector origins along classbox edges to prevent overlaps',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/07 00:00', text: 'Add a visual test that multiple connectors leaving one classbox use distinct positions along its edge, preventing overlapping paths and unnecessary knee points.' },
    ],
  },
}

function readConnectorScreenPoints(elements: Element[]): connectorSupport.ConnectorStartPoint[] {
  const points: connectorSupport.ConnectorStartPoint[] = [];
  for (const element of elements) {
    const path: SVGPathElement = element as SVGPathElement;
    // UNTRUST-ALLOW-NULLISH: SVG getScreenCTM returns null for detached paths; report a non-finite point so the geometry assertion fails visibly instead of inventing a screen location.
    const matrix: DOMMatrix | null = path.getScreenCTM();
    const point: DOMPoint = matrix ? path.getPointAtLength(0).matrixTransform(matrix) : new DOMPoint(Number.NaN, Number.NaN);
    points.push({ x: point.x, y: point.y });
  }
  return points;
}

export function registerConnectorPortDistributionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(connectorSupport.CONNECTED_CLASSES);
    await page.reload();

    const sourceClassBox: Locator = page.locator(`[data-class-name="${connectorSupport.SOURCE_CLASS_NAME}"]`);
    const sourceConnectors: Locator = page.locator(`.joint-link[data-source-class="${connectorSupport.SOURCE_CLASS_NAME}"] path[joint-selector="line"]`);
    await sourceClassBox.waitFor();
    await sourceConnectors.first().waitFor();
    const connectorStarts: connectorSupport.ConnectorStartPoint[] = await sourceConnectors.evaluateAll(connectorSupport.readConnectorStartPoints);
    const bothOutgoingConnectorsRendered: boolean = connectorStarts.length === 2;
    assert.equal(bothOutgoingConnectorsRendered, true, 'The source class should draw both outgoing connectors.');

    const firstOrigin: connectorSupport.ConnectorStartPoint = connectorStarts[0] ?? { x: Number.NaN, y: Number.NaN };
    const secondOrigin: connectorSupport.ConnectorStartPoint = connectorStarts[1] ?? { x: Number.NaN, y: Number.NaN };
    const originDistance: number = Math.abs(firstOrigin.x - secondOrigin.x) + Math.abs(firstOrigin.y - secondOrigin.y);
    const connectorStartsDetails: string = JSON.stringify(connectorStarts);
    const connectorOriginSeparationFailureMessage: string = `Outgoing connector origins should use separate edge positions: ${connectorStartsDetails}.`;
    assert.ok(originDistance >= 10, connectorOriginSeparationFailureMessage);
    const sourceBounds: OptionalBrowserBoundsT = await sourceClassBox.locator('rect[joint-selector="body"]').boundingBox();
    assert.ok(sourceBounds);
    const headerBounds: OptionalBrowserBoundsT = await sourceClassBox.locator('rect[joint-selector="header"]').boundingBox();
    assert.ok(headerBounds);
    const boxTop: number = Math.min(sourceBounds.y, headerBounds.y);
    const boxHeight: number = Math.max(sourceBounds.y + sourceBounds.height, headerBounds.y + headerBounds.height) - boxTop;
    const originScreenPoints: connectorSupport.ConnectorStartPoint[] = await sourceConnectors.evaluateAll(readConnectorScreenPoints);
    for (const point of originScreenPoints) {
      const onHorizontalEdge: boolean = Math.abs(point.y - boxTop) < 6 || Math.abs(point.y - boxTop - boxHeight) < 6;
      const coordinate: number = onHorizontalEdge ? point.x : point.y;
      const start: number = onHorizontalEdge ? sourceBounds.x : boxTop;
      const length: number = onHorizontalEdge ? sourceBounds.width : boxHeight;
      const originIsInsideCentralEdgeRegion: boolean = coordinate >= start + length * 0.1 - 1 && coordinate <= start + length * 0.9 + 1;
      const invalidPortMessage: string = `Port ${coordinate}, edge start ${start}, length ${length}.`;
      assert.ok(originIsInsideCentralEdgeRegion, invalidPortMessage);
    }
  
  });
}
