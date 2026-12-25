import type { OptionalBrowserBoundsT } from '../../support/browser-bounds.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import * as connectorSupport from './connector-port-distribution.support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


type BoundingBoxT = NonNullable<OptionalBrowserBoundsT>;

function doesConnectorCrossPaddedBox(element: Element, box: BoundingBoxT): boolean {
  const path: SVGPathElement = element as SVGPathElement;
  // UNTRUST-ALLOW-NULLISH: SVG getScreenCTM returns null when a path is detached; without a transform its location cannot be compared to the classbox boundary.
  const matrix: DOMMatrix | null = path.getScreenCTM();
  if (!matrix) return true;
  for (let distance: number = 0; distance <= path.getTotalLength(); distance += 1) {
    const point: DOMPoint = path.getPointAtLength(distance).matrixTransform(matrix);
    if (point.x > box.x - 9 && point.x < box.x + box.width + 9 && point.y > box.y - 9 && point.y < box.y + box.height + 9) return true;
  }
  return false;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'routes around a tall intervening box without hiding the connector',
  testType: 'playwright',
  prompt: {
    availability: 'unavailable',
    reason: 'This pre-existing visual routing scenario was separated from a combined test module.',
    history: [],
  },
}

export function registerConnectorTallInterveningBoxCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const classes: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
      { 
        name: 'BridgeClient', 
        component: '', 
        methods: Array.from({ length: 16 }, (_: unknown, index: number): unknown => ({ name: `method${index}`, overloads: [{ args: [] }] })),
        relations: [
        { 
          kind: 'REF', 
          name: 'socket', 
          target: 'BridgeSocket', 
          many: false },
        { 
          kind: 'REF', 
          name: 'socketFactory', 
          target: 'BridgeSocketFactory', 
          many: false },
      ] },
      { 
        name: 'BridgeSocket', 
        component: '', 
        methods: Array.from({ length: 5 }, (_: unknown, index: number): unknown => ({ name: `socketMethod${index}`, overloads: [{ args: [] }] })),
        relations: [] },
      { 
        name: 'BridgeSocketFactory', 
        component: '', 
        methods: [{ name: 'create', overloads: [{ args: [] }] }], 
        relations: [] },
    ]);
    await setVisualClasses(classes);
    await page.reload();
    const blocker: Locator = page.locator('[data-class-name="BridgeSocket"] rect[joint-selector="body"]');
    const connector: Locator = page.locator('.joint-link[data-source-class="BridgeClient"][data-target-class="BridgeSocketFactory"] path[joint-selector="line"]');
    await blocker.waitFor();
    await connector.waitFor();
    const bounds: OptionalBrowserBoundsT = await blocker.boundingBox();
    assert.ok(bounds);
    const crosses: boolean = await connector.evaluate(doesConnectorCrossPaddedBox, bounds);
    assert.equal(crosses, false, 'The factory connector must stay outside the 10px padded BridgeSocket boundary.');
  
  });
}
