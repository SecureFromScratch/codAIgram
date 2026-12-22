import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import * as connectorSupport from './connector-port-distribution.support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'avoids long shared path segments between parallel connectors',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/11 00:00', text: 'Add several parallel connectors between the same pair of classboxes and check that they avoid long shared path segments. A single crossing point is allowed where the layout cannot separate every segment.' },
    ],
  },
}

export function registerParallelConnectorPathsCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const parallelClasses: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
      {
        name: 'ParallelConnectorSource',
        component: '',
        methods: [{ name: 'send', overloads: [{ args: [] }] }],
        relations: [
          { 
            kind: 'REF', 
            name: 'first', 
            target: 'ParallelConnectorTarget', 
            many: false },
          { 
            kind: 'REF', 
            name: 'second', 
            target: 'ParallelConnectorTarget', 
            many: false },
          { 
            kind: 'REF', 
            name: 'third', 
            target: 'ParallelConnectorTarget', 
            many: false },
          { 
            kind: 'REF', 
            name: 'fourth', 
            target: 'ParallelConnectorTarget', 
            many: false },
        ],
      },
      {
        name: 'ParallelConnectorTarget',
        component: '',
        methods: [{ name: 'receive', overloads: [{ args: [] }] }],
        relations: [],
      },
    ]);
    await setVisualClasses(parallelClasses);
    await page.reload();

    const connectorPaths: Locator = page.locator('.joint-link[data-source-class="ParallelConnectorSource"][data-target-class="ParallelConnectorTarget"] path[joint-selector="line"]');
    await connectorPaths.first().waitFor();
    const connectorSamples: connectorSupport.ConnectorSamplePoint[][] = await connectorPaths.evaluateAll(connectorSupport.readConnectorInteriorSamples);
    assert.equal(connectorSamples.length, 4, 'The fixture should render four parallel relationship connectors.');
    const everyConnectorHasInteriorSamples: boolean = connectorSamples.every((samples: connectorSupport.ConnectorSamplePoint[]) : boolean => samples.length > 0);
    assert.ok(everyConnectorHasInteriorSamples, 'Each connector should have measurable interior path points.');
    const maximumSharedSamples: number = connectorSupport.maximumSharedPathSamples(connectorSamples);
    const connectorPathData: string[] = await connectorPaths.evaluateAll((elements: Element[]) => elements.map((element: Element) : string => element.getAttribute('d') ?? ''));
    const connectorPathsHaveLimitedSharedSamples: boolean = maximumSharedSamples <= 2;
    const sharedConnectorPathFailureMessage: string = `Parallel connector paths should avoid long shared segments; most shared samples for a pair: ${String(maximumSharedSamples)}. Paths: ${JSON.stringify(connectorPathData)}.`;
    assert.ok(connectorPathsHaveLimitedSharedSamples, sharedConnectorPathFailureMessage);
  
  });
}
