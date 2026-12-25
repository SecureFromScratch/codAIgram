import assert from 'node:assert/strict';
import type { Response } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests, type ClassDetailsT } from '@codaigram/shared/class-types';


const LINKED_PARTIAL_NAMES: readonly string[] = [
  'LinkedPartialOne',
  'LinkedPartialTwo',
  'LinkedPartialThree',
  'LinkedPartialFour',
  'LinkedPartialFive',
  'LinkedPartialSix',
];

interface ClassBoxBounds {
  readonly name: string;
  readonly top: number;
  readonly bottom: number;
}
interface ConnectedRelationInput {
  readonly kind: 'REF';
  readonly name: string;
  readonly target: string;
  // UNTRUST-ALLOW-BOOLEAN: This test fixture mirrors the stable ClassDetails relation wire field; using a domain enum here would misrepresent the server/client contract under test.
  readonly many: boolean;
}

function createConnectedRelation(name: string, index: number): ConnectedRelationInput {
  return {
    kind: 'REF',
    name: `linked${String(index)}`,
    target: name,
    many: false,
  };
}

function createLinkedPartialClass(name: string) {
  return {
    name,
    component: '',
    methods: [],
    relations: [],
    state: 'partial',
  };
}

function createStandaloneBehaviorClass(_value: unknown, index: number) {
  return behaviorClass(`StandaloneBehavior${String(index + 1)}`);
}

const CONNECTED_RELATIONS: readonly ConnectedRelationInput[] = LINKED_PARTIAL_NAMES.map(createConnectedRelation);

export const GRAPH_LAYOUT_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: 'Coordinator',
    component: '',
    methods: [{ name: 'execute', overloads: [{ args: [] }] }],
    relations: [...CONNECTED_RELATIONS, { 
      kind: 'REF', 
      name: 'record', 
      target: 'ConnectedDataRecord', 
      many: false }],
  },
  ...LINKED_PARTIAL_NAMES.map(createLinkedPartialClass),
  ...Array.from({ length: 8 }, createStandaloneBehaviorClass),
  { 
    name: 'CallableProperty', 
    component: '', 
    methods: [{
      name: 'callback',
      overloads: [{ args: [{ arg: '+RW', t: '() => void' }] }] }],
    relations: [] },
  plainDataClass('ConnectedDataRecord'),
  ...Array.from({ length: 4 }, (_, index: number): unknown => plainDataClass(`PlainData${String(index + 1)}`)),
  { 
    name: 'StateChoice', 
    component: '', 
    methods: [], 
    relations: [], 
    state: 'union', 
    aliasType: 'string | number' },
  { 
    name: 'UnconnectedPartialOne', 
    component: '', 
    methods: [], 
    relations: [], 
    state: 'partial' },
  { 
    name: 'UnconnectedPartialTwo', 
    component: '', 
    methods: [], 
    relations: [], 
    state: 'partial' },
]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps connected classes above dense standalone and plain-data groups',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/07 00:00', text: 'Add a large mixed-graph visual test. Connected classes must be packed from the graph top, unconnected behavior-bearing classes must be densely grouped below them, and plain-data plus unconnected partial classes must form the bottom group.' },
      { when: '2026/12/11 00:00', text: 'Require the vertical gaps between connected and standalone behavior groups, and between behavior and bottom data groups, to be triple their previous 24px value (72px). Standalone row spacing is separately tested at 48px.' },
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

    const graphTop: number = await page.locator('.canvas').evaluate((element: Element): number => element.getBoundingClientRect().top);
    const boxBounds: ClassBoxBounds[] = await classBoxBounds();
    const connectedNames: readonly string[] = ['Coordinator', 'ConnectedDataRecord', ...LINKED_PARTIAL_NAMES];
    const behaviorNames: readonly string[] = ['Coordinator', ...Array.from({ length: 8 }, (_, index: number) : string => `StandaloneBehavior${String(index + 1)}`), 'CallableProperty'];
    const bottomNames: readonly string[] = [
      ...Array.from({ length: 4 }, (_, index: number) : string => `PlainData${String(index + 1)}`),
      'StateChoice',
      'UnconnectedPartialOne',
      'UnconnectedPartialTwo',
    ];
    const connectedBounds: { name: string; top: number; bottom: number }[] = namedBounds(boxBounds, connectedNames);
    const behaviorBounds: { name: string; top: number; bottom: number }[] = namedBounds(boxBounds, behaviorNames);
    const bottomBounds: { name: string; top: number; bottom: number }[] = namedBounds(boxBounds, bottomNames);
    const connectedTop: number = Math.min(...connectedBounds.map((bounds) : number => bounds.top));
    const connectedBottom: number = Math.max(...connectedBounds.map((bounds) : number => bounds.bottom));
    const behaviorBottom: number = Math.max(...behaviorBounds.map((bounds) : number => bounds.bottom));
    const bottomTop: number = Math.min(...bottomBounds.map((bounds) : number => bounds.top));
    const graphBottom: number = Math.max(...boxBounds.map((bounds) : number => bounds.bottom));
    const dataGroupBottom: number = Math.max(...bottomBounds.map((bounds) : number => bounds.bottom));
    const renderedConnectorCount: number = await page.locator('.canvas .joint-link').count();

    const connectedClassesStartNearGraphTop: boolean = connectedTop > graphTop && connectedTop - graphTop <= 80;
    assert.ok(connectedClassesStartNearGraphTop, 'connected classes should leave only the small routing-label clearance needed at the graph top');
    const connectedClassGroupHeight: number = connectedBottom - connectedTop;
    const connectedClassGroupIsCompact: boolean = connectedClassGroupHeight <= 260;
    const connectedClassGroupFailureMessage: string = `connected classes should be grouped near the top, but span ${String(connectedClassGroupHeight)}px`;
    assert.ok(connectedClassGroupIsCompact, connectedClassGroupFailureMessage);
    const standaloneBehaviorTop: number = Math.min(...behaviorBounds.filter((bounds) : boolean => bounds.name !== 'Coordinator').map((bounds) : number => bounds.top));
    const behaviorGroupGap: number = standaloneBehaviorTop - connectedBottom;
    const behaviorGroupsAreSeparated: boolean = behaviorGroupGap >= 72;
    const behaviorGroupGapFailureMessage: string = `connected and standalone behavior groups need 72px separation; got ${String(behaviorGroupGap)}px`;
    assert.ok(behaviorGroupsAreSeparated, behaviorGroupGapFailureMessage);
    const bottomDataGroupGap: number = bottomTop - behaviorBottom;
    const bottomDataGroupIsSeparated: boolean = bottomDataGroupGap >= 72;
    const bottomDataGroupGapFailureMessage: string = `behavior and bottom data groups need 72px separation; got ${String(bottomDataGroupGap)}px`;
    assert.ok(bottomDataGroupIsSeparated, bottomDataGroupGapFailureMessage);
    const bottomDataGroupHeight: number = dataGroupBottom - bottomTop;
    const bottomDataGroupIsDense: boolean = bottomDataGroupHeight <= 300;
    const bottomDataGroupFailureMessage: string = `the bottom data group should be dense, but spans ${String(bottomDataGroupHeight)}px`;
    assert.ok(bottomDataGroupIsDense, bottomDataGroupFailureMessage);
    const dataBoxesReachGraphBottom: boolean = Math.abs(dataGroupBottom - graphBottom) <= 1;
    assert.ok(dataBoxesReachGraphBottom, 'plain-data and unconnected partial boxes should occupy the bottom of the diagram');
    assert.equal(renderedConnectorCount, 7, 'connected classes retain their relationship connectors even when plain-data targets move to the bottom');
  });
}

function behaviorClass(name: string): unknown {
  return {
    name,
    component: '',
    sourceFile: 'editor',
    methods: [{ name: 'execute', overloads: [{ args: [] }] }],
    relations: [],
  };
}

function plainDataClass(name: string): unknown {
  return {
    name,
    component: '',
    sourceFile: 'editor',
    methods: [{
      name: 'identifier',
      overloads: [{ args: [{ arg: '+RW', t: 'string' }] }],
    }],
    relations: [],
  };
}

async function classBoxBounds(): Promise<ClassBoxBounds[]> {
  return page.locator('.canvas [data-class-name]').evaluateAll(readClassBoxBounds);
}

function readClassBoxBounds(elements: Element[]): ClassBoxBounds[] {
  const boundsList: ClassBoxBounds[] = [];
  for (const element of elements) {
    const box: Element = element.querySelector('rect[joint-selector="header"], rect[joint-selector="body"]') as Element;
    const bounds: DOMRect = box.getBoundingClientRect();
    boundsList.push({
      name: element.getAttribute('data-class-name') ?? '',
      top: bounds.top,
      bottom: bounds.bottom,
    });
  }
  return boundsList;
}

function namedBounds(
  allBounds: readonly ClassBoxBounds[],
  names: readonly string[],
): ClassBoxBounds[] {
  return allBounds.filter((bounds) : boolean => names.includes(bounds.name));
}
