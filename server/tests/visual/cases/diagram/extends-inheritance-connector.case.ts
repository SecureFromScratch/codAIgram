import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';

const CHILD_CLASS_NAME: string = 'InheritanceChild';
const BASE_CLASS_NAME: string = 'InheritanceBase';

const INHERITANCE_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: CHILD_CLASS_NAME,
    component: '',
    extends: BASE_CLASS_NAME,
    methods: [{ name: 'childMethod', overloads: [{ args: [] }] }],
    relations: [],
  },
  {
    name: BASE_CLASS_NAME,
    component: '',
    methods: [{ name: 'baseMethod', overloads: [{ args: [] }] }],
    relations: [],
  },
]);

interface InheritanceConnectorMarker {
  readonly sourceName: string;
  readonly targetName: string;
  readonly markerEnd: string;
  readonly markerPath: string;
  readonly markerFill: string;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'connects extends to the base class with a UML triangle',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/25 00:00', text: 'Render an inheritance connector from child to base and verify a hollow triangle arrowhead at the base class.' }],
  },
};

export function registerExtendsInheritanceConnectorCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(INHERITANCE_CLASSES);
    await page.reload();

    const connectorCount: number = await page.locator(`.joint-link[data-source-class="${CHILD_CLASS_NAME}"][data-target-class="${BASE_CLASS_NAME}"]`).count();
    assert.equal(connectorCount, 1, 'The child extends relation should create exactly one connector to its base class.');
    const marker: InheritanceConnectorMarker = await page.evaluate(readInheritanceConnectorMarker, { childClassName: CHILD_CLASS_NAME, baseClassName: BASE_CLASS_NAME });
    assert.equal(marker.sourceName, CHILD_CLASS_NAME, 'The connector should start at the extending child class.');
    assert.equal(marker.targetName, BASE_CLASS_NAME, 'The connector should point toward the extended base class.');
    assert.notEqual(marker.markerEnd, 'none', 'The base-class end should have an arrow marker.');
    assert.match(marker.markerPath, /Z\s*$/u, `The UML inheritance arrowhead should be a closed triangle; path=${marker.markerPath}.`);
    assert.equal(marker.markerFill, '#fff', 'The UML inheritance triangle should be hollow.');
  });
}

function readInheritanceConnectorMarker(input: { childClassName: string; baseClassName: string }): InheritanceConnectorMarker {
  // UNTRUST-ALLOW-NULLISH: The connector is asserted by the test before this reader runs; a missing line or SVG marker is surfaced as a fixture error rather than represented with incomplete geometry.
  const link: Element | null = document.querySelector(`.joint-link[data-source-class="${input.childClassName}"][data-target-class="${input.baseClassName}"]`);
  const line: Element | null = link?.querySelector('path[joint-selector="line"]') ?? null;
  const markerEnd: string = line?.getAttribute('marker-end') ?? '';
  const markerId: string = markerEnd.match(/#([^\)]+)/u)?.[1] ?? '';
  const marker: Element | null = markerId ? document.getElementById(markerId) : null;
  const markerPath: Element | null = marker?.querySelector('path') ?? null;
  if (!link || !line || !markerPath) window.logAndThrow(new Error(`Missing inheritance marker for ${input.childClassName} -> ${input.baseClassName}.`));
  return {
    sourceName: link.getAttribute('data-source-class') ?? '',
    targetName: link.getAttribute('data-target-class') ?? '',
    markerEnd,
    markerPath: markerPath.getAttribute('d') ?? '',
    markerFill: markerPath.getAttribute('fill') ?? '',
  };
}
