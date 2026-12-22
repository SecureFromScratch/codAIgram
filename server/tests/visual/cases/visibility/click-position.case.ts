import type { TestCaseMetadata } from "../../../test-case-metadata.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Locator } from "playwright";
import { page, setVisualClasses } from "../../test-support.js";
import type { ClassDetailsT } from "../../../../dist/memory-repository.js";
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps class positions and graph scroll when toggling classes in a large connected diagram',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: "2026/11/15 23:42", text: "add a visual test - clicking on a class (making it visible or not in the text editor) does not move the graph view (that clicked grpah remains in the same screen position)." },
      { when: "2026/11/16 01:00", text: "i think this is not tested, or if it is then not with enough classes. use at least 10 classes, with some having connectors. you can base this on the mock-project's structure.: add a visual test - clicking on a class (making it visible or not in the text editor) does not move the graph view (that clicked grpah remains in the same screen position)." },
    ],
  },
};

const LARGE_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: 'AssigneeContract',
    component: '',
    methods: [{ name: 'assign', overloads: [{ args: [] }] }],
    relations: [],
  },
  {
    name: 'ChildTask',
    component: '',
    methods: [],
    relations: [],
    state: 'partial'
  },
  {
    name: 'Queue',
    component: '',
    methods: [{ name: 'push', overloads: [{ args: [] }] }],
    relations: [],
  },
  {
    name: 'Task',
    component: '',
    methods: [{ name: 'assign', overloads: [{ args: [] }] }],
    relations: [
      {
        kind: 'UNK',
        name: 'contract',
        target: 'TaskContract',
        many: false
    },
      {
        kind: 'UNK',
        name: 'children',
        target: 'ChildTask',
        many: true
    },
      {
        kind: 'UNK',
        name: 'assignees',
        target: 'AssigneeContract',
        many: true
    },
    ],
  },
  {
    name: 'TaskContract',
    component: '',
    methods: [{ name: 'describe', overloads: [{ args: [] }] }],
    relations: [{ kind: 'UNK', name: 'task', target: 'Task', many: false }],
  },
  {
    name: 'TaskAudit',
    component: '',
    methods: [{ name: 'record', overloads: [{ args: [] }] }],
    relations: [{ kind: 'REF', name: 'task', target: 'Task', many: false }],
  },
  { 
    name: 'UnusedError', 
    component: '', 
    methods: [], 
    relations: [], },
  { 
    name: 'DerivedError', 
    component: '', 
    methods: [], 
    relations: [], },
  { 
    name: 'ThrownError', 
    component: '', 
    methods: [], 
    relations: [], },
  { 
    name: 'LoggedError', 
    component: '', 
    methods: [], 
    relations: [], },
  { 
    name: 'VariableError', 
    component: '', 
    methods: [], 
    relations: [], },
  { 
    name: 'ThrownValue', 
    component: '', 
    methods: [], 
    relations: [], },
]);

interface GraphScrollPosition {
  readonly left: number;
  readonly top: number;
}

type ClassBoundsT = NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>;

async function verifyClassVisibility(name: string, visible: boolean, box: Locator, original: ClassBoundsT, scroll: GraphScrollPosition): Promise<void> {
  await page.locator(`[data-class-name="${name}"]`).click();
  await page.waitForFunction(({ className, expected }) => Boolean(document.querySelector(`[data-class-name="${className}"] [data-eye-badge]`)) === expected, { className: name, expected: visible });
  const current: Awaited<ReturnType<Locator['boundingBox']>> = await box.boundingBox();
  assert.ok(current);
  const classScreenPositionIsStable: boolean = Math.abs(current.x - original.x) < 1 && Math.abs(current.y - original.y) < 1;
  const classPositionChangeMessage: string = `${name} moved after visibility toggle`;
  assert.ok(classScreenPositionIsStable, classPositionChangeMessage);
  const canvasScrollAfterVisibilityToggle: { left: number; top: number } = await page.locator('.canvas').evaluate((element: HTMLElement): { left: number; top: number } => ({ left: element.scrollLeft, top: element.scrollTop }));
  assert.deepEqual(canvasScrollAfterVisibilityToggle, scroll);
}

async function verifyClassPosition(name: string): Promise<void> {
  const box: Locator = page.locator(`[data-class-name="${name}"] rect`).first();
  await box.scrollIntoViewIfNeeded();
  const original: Awaited<ReturnType<Locator['boundingBox']>> = await box.boundingBox();
  assert.ok(original);
  const scroll: GraphScrollPosition = await page.locator('.canvas').evaluate((element: HTMLElement) => ({ left: element.scrollLeft, top: element.scrollTop }));
  await verifyClassVisibility(name, true, box, original, scroll);
  await verifyClassVisibility(name, false, box, original, scroll);
}

export function registerClickPositionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(LARGE_CLASSES);
    await page.reload();
    await page.locator('[data-class-name="Task"]').waitFor();
     const renderedClassBoxCount: number = await page.locator('[data-class-name]').count();
     assert.equal(renderedClassBoxCount, LARGE_CLASSES.length);
     const renderedConnectorCountIsSufficient: boolean = await page.locator('.joint-link').count() >= 4;
     assert.ok(renderedConnectorCountIsSufficient);
    const classNames: readonly string[] = ['Task', 'TaskContract', 'ThrownValue'];
    for (const name of classNames) await verifyClassPosition(name);
  });
}
