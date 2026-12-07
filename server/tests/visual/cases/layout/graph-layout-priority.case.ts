import assert from 'node:assert/strict';
import type { Response } from 'playwright';
import { test } from 'node:test';
import type { ClassDetails } from '../../../../dist/memory-repository.js';
import type { ClassRelation } from '@codaigram/shared/class-types';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';

const LINKED_PARTIAL_NAMES: readonly string[] = [
  'LinkedPartialOne',
  'LinkedPartialTwo',
  'LinkedPartialThree',
  'LinkedPartialFour',
  'LinkedPartialFive',
  'LinkedPartialSix',
];

const CONNECTED_RELATIONS: readonly ClassRelation[] = LINKED_PARTIAL_NAMES.map((name: string, index: number) => ({
  kind: 'REF',
  name: `linked${String(index)}`,
  target: name,
  many: false,
}));

export const GRAPH_LAYOUT_CLASSES: readonly ClassDetails[] = [
  {
    name: 'Coordinator',
    component: '',
    methods: [{ name: 'execute', overloads: [[]] }],
    relations: [...CONNECTED_RELATIONS, { kind: 'REF', name: 'record', target: 'ConnectedDataRecord', many: false }],
  },
  ...LINKED_PARTIAL_NAMES.map((name: string) : ClassDetails => ({ name, component: '', methods: [], relations: [], state: 'partial' })),
  ...Array.from({ length: 8 }, (_, index: number) : ClassDetails => behaviorClass(`StandaloneBehavior${String(index + 1)}`)),
  { name: 'CallableProperty', component: '', methods: [{ name: 'callback', overloads: [[{ arg: '+RW', t: '() => void' }]] }], relations: [] },
  plainDataClass('ConnectedDataRecord'),
  ...Array.from({ length: 4 }, (_, index: number) : ClassDetails => plainDataClass(`PlainData${String(index + 1)}`)),
  { name: 'StateChoice', component: '', methods: [], relations: [], state: 'union', aliasType: 'string | number' },
  { name: 'UnconnectedPartialOne', component: '', methods: [], relations: [], state: 'partial' },
  { name: 'UnconnectedPartialTwo', component: '', methods: [], relations: [], state: 'partial' },
];

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps connected classes above dense standalone and plain-data groups',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/07 00:00', text: 'Add a large mixed-graph visual test. Connected classes must be packed from the graph top, unconnected behavior-bearing classes must be densely grouped below them, and plain-data plus unconnected partial classes must form the bottom group.' },
    ],
  },
};

export function registerGraphLayoutPriorityCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(GRAPH_LAYOUT_CLASSES);
    const classesRequest: Promise<Response> = page.waitForResponse((response: Response) =>
      new URL(response.url()).pathname.endsWith('/getClasses') && response.status() === 200);
    await page.reload();
    await classesRequest;
    await page.locator('.canvas [data-class-name="UnconnectedPartialTwo"]').waitFor({ state: 'visible' });

    const graphTop: number = await page.locator('.canvas').evaluate((element: Element) => element.getBoundingClientRect().top);
    const expectedTopSpacing: number = await page.evaluate(() => window.innerHeight * 0.01);
    const boxBounds: { name: string; top: number; bottom: number }[] = await classBoxBounds();
    const connectedNames: readonly string[] = ['Coordinator', ...LINKED_PARTIAL_NAMES];
    const behaviorNames: readonly string[] = ['Coordinator', ...Array.from({ length: 8 }, (_, index: number) : string => `StandaloneBehavior${String(index + 1)}`), 'CallableProperty'];
    const bottomNames: readonly string[] = [
      ...Array.from({ length: 4 }, (_, index: number) : string => `PlainData${String(index + 1)}`),
      'ConnectedDataRecord',
      'StateChoice',
      'UnconnectedPartialOne',
      'UnconnectedPartialTwo',
    ];
    const connectedBounds: { name: string; top: number; bottom: number }[] = namedBounds(boxBounds, connectedNames);
    const behaviorBounds: { name: string; top: number; bottom: number }[] = namedBounds(boxBounds, behaviorNames);
    const bottomBounds: { name: string; top: number; bottom: number }[] = namedBounds(boxBounds, bottomNames);
    const connectedTop: number = Math.min(...connectedBounds.map((bounds) => bounds.top));
    const connectedBottom: number = Math.max(...connectedBounds.map((bounds) => bounds.bottom));
    const behaviorBottom: number = Math.max(...behaviorBounds.map((bounds) => bounds.bottom));
    const bottomTop: number = Math.min(...bottomBounds.map((bounds) => bounds.top));
    const graphBottom: number = Math.max(...boxBounds.map((bounds) => bounds.bottom));
    const dataGroupBottom: number = Math.max(...bottomBounds.map((bounds) => bounds.bottom));
    const renderedConnectorCount: number = await page.locator('.canvas .joint-link').count();

    assert.ok(Math.abs(connectedTop - graphTop - expectedTopSpacing) <= 2, 'the connected class group should begin 1vh below the graph top');
    assert.ok(connectedBottom - connectedTop <= 260, `connected classes should be grouped near the top, but span ${String(connectedBottom - connectedTop)}px`);
    assert.ok(connectedBottom < Math.min(...behaviorBounds.filter((bounds) => bounds.name !== 'Coordinator').map((bounds) => bounds.top)), 'connected classes should precede the standalone behavior group');
    assert.ok(behaviorBottom < bottomTop, 'plain-data and unconnected partial boxes should follow every behavior-bearing class');
    assert.ok(dataGroupBottom - bottomTop <= 300, `the bottom data group should be dense, but spans ${String(dataGroupBottom - bottomTop)}px`);
    assert.ok(Math.abs(dataGroupBottom - graphBottom) <= 1, 'plain-data and unconnected partial boxes should occupy the bottom of the diagram');
    assert.equal(renderedConnectorCount, 7, 'connected classes retain their relationship connectors even when plain-data targets move to the bottom');
  });
}

function behaviorClass(name: string): ClassDetails {
  return { name, component: '', methods: [{ name: 'execute', overloads: [[]] }], relations: [] };
}

function plainDataClass(name: string): ClassDetails {
  return { name, component: '', methods: [{ name: 'identifier', overloads: [[{ arg: '+RW', t: 'string' }]] }], relations: [] };
}

async function classBoxBounds(): Promise<{ name: string; top: number; bottom: number }[]> {
  return page.locator('.canvas [data-class-name]').evaluateAll((elements: Element[]) => elements.map((element: Element) => {
    const box: Element = element.querySelector('rect[joint-selector="header"], rect[joint-selector="body"]') as Element;
    const bounds: DOMRect = box.getBoundingClientRect();
    return { name: element.getAttribute('data-class-name') ?? '', top: bounds.top, bottom: bounds.bottom };
  }));
}

function namedBounds(
  allBounds: readonly { name: string; top: number; bottom: number }[],
  names: readonly string[],
): { name: string; top: number; bottom: number }[] {
  return allBounds.filter((bounds) => names.includes(bounds.name));
}
