import type { OptionalBrowserBoundsT } from '../../support/browser-bounds.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import * as connectorSupport from './connector-port-distribution.support.js';

type BoundingBoxT = NonNullable<OptionalBrowserBoundsT>;

function doesConnectorCrossBox(element: Element, box: BoundingBoxT): boolean {
  if (!(element instanceof SVGPathElement)) return true;
  // UNTRUST-ALLOW-NULLISH: SVG paths without an attached rendered screen transform have no usable viewport coordinates, so the geometry predicate treats them as failing the route check.
  const transform: DOMMatrix | null = element.getScreenCTM();
  if (!transform) return true;
  const length: number = element.getTotalLength();
  for (let distance: number = 0; distance <= length; distance += 2) {
    const point: DOMPoint = element.getPointAtLength(distance).matrixTransform(transform);
    if (point.x > box.x + 1 && point.x < box.x + box.width - 1 && point.y > box.y + 1 && point.y < box.y + box.height - 1) return true;
  }
  return false;
}

function doConnectorEndsLeavePerpendicularly(element: Element): boolean | string {
  const path: SVGPathElement = element as SVGPathElement;
  // UNTRUST-ALLOW-NULLISH: Browser SVG APIs can omit a transform for a detached path, and the following guard reports that missing geometry as a connector endpoint failure.
  const matrix: DOMMatrix | null = path.getScreenCTM();
  // UNTRUST-ALLOW-NULLISH: A path may not belong to a rendered joint link, so closest() can return null and the function reports a clear diagnostic instead of inspecting absent metadata.
  const link: Element | null = path.closest('.joint-link');
  if (!matrix || !link) return 'Missing path transform or link.';
  const length: number = path.getTotalLength();
  if (length < 10) return false;
  for (const endpoint of ['source', 'target']) {
    // UNTRUST-ALLOW-NULLISH: Missing source or target class metadata is an invalid connector fixture; getAttribute returns null and the geometry check safely reports its absent endpoint.
    const name: string | null = link.getAttribute(`data-${endpoint}-class`);
    let box: Element | undefined;
    for (const candidate of document.querySelectorAll('[data-class-name]')) {
      if (candidate.getAttribute('data-class-name') === name) {
        box = candidate;
        break;
      }
    }
    // UNTRUST-ALLOW-NULLISH: Test fixtures can omit either SVG rectangle; browser queries use null for that absence, which lets the endpoint check explain incomplete class geometry.
    const body: Element | null = box?.querySelector('rect[joint-selector="body"]') ?? null;
    // UNTRUST-ALLOW-NULLISH: Some class states omit a separate header rectangle, so the browser's null result is intentionally preserved and excluded from the measured bounds.
    const header: Element | null = box?.querySelector('rect[joint-selector="header"]') ?? null;
    if (!body) return `Missing ${endpoint} class body.`;
    const rectangles: DOMRect[] = [body, ...(header ? [header] : [])].map((item: Element): DOMRect => item.getBoundingClientRect());
    const left: number = Math.min(...rectangles.map((rect: DOMRect): number => rect.left));
    const right: number = Math.max(...rectangles.map((rect: DOMRect): number => rect.right));
    const top: number = Math.min(...rectangles.map((rect: DOMRect): number => rect.top));
    const bottom: number = Math.max(...rectangles.map((rect: DOMRect): number => rect.bottom));
    const start: DOMPoint = path.getPointAtLength(endpoint === 'source' ? 0 : length).matrixTransform(matrix);
    const next: DOMPoint = path.getPointAtLength(endpoint === 'source' ? 5 : length - 5).matrixTransform(matrix);
    const horizontal: boolean = Math.abs(start.x - left) < 2 || Math.abs(start.x - right) < 2;
    const vertical: boolean = Math.abs(start.y - top) < 2 || Math.abs(start.y - bottom) < 2;
    if (horizontal && Math.abs(next.y - start.y) < 1 && Math.abs(next.x - start.x) >= 4.5) continue;
    if (vertical && Math.abs(next.x - start.x) < 1 && Math.abs(next.y - start.y) >= 4.5) continue;
    return `${endpoint} start=${JSON.stringify({ x: start.x, y: start.y })} next=${JSON.stringify({ x: next.x, y: next.y })} bounds=${JSON.stringify({ left, right, top, bottom })}`;
  }
  return true;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'routes a connector around an unrelated class box',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/07 00:00', text: 'Improve layout so a connector from BridgeClient to BridgeSocketFactory is not obscured by BridgeSocket.' },
    ],
  },
}

export function registerConnectorObstaclePathCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(connectorSupport.CONNECTED_CLASSES);
    await page.reload();
    const blocker: Locator = page.locator(`[data-class-name="${connectorSupport.FIRST_TARGET_NAME}"]`);
    const connector: Locator = page.locator(`.joint-link[data-source-class="${connectorSupport.SOURCE_CLASS_NAME}"][data-target-class="${connectorSupport.SECOND_TARGET_NAME}"] path[joint-selector="line"]`);
    await blocker.waitFor();
    await connector.waitFor();
    const bounds: OptionalBrowserBoundsT = await blocker.boundingBox();
    assert.ok(bounds);
    const crossesBox: boolean = await connector.evaluate(doesConnectorCrossBox, bounds);
    assert.equal(crossesBox, false, 'The connector must not pass through the intervening class box.');
    const endpointsLeavePerpendicularly: boolean | string = await connector.evaluate(doConnectorEndsLeavePerpendicularly);
    const connectorPathDescription: string = await connector.evaluate((element: Element): string => (element as SVGPathElement).getAttribute('d') ?? '');
    const endpointFailureMessage: string = `Both connector ends must run straight away from the box for at least 5px: ${endpointsLeavePerpendicularly}; ${JSON.stringify(connectorPathDescription)}.`;
    assert.equal(endpointsLeavePerpendicularly, true, endpointFailureMessage);
  
  });
}
