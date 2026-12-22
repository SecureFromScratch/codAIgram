import assert from 'node:assert/strict';
import type { Response } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const LAYOUT_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: 'PlainData',
    component: '',
    methods: [{
      name: 'identifier',
      overloads: [{ args: [{ arg: '+RW', t: 'string' }] }]
    }],
    relations: [],
  },
  {
    name: 'ConnectedBehavior',
    component: '',
    methods: [{ name: 'execute', overloads: [{ args: [] }] }],
    relations: [{ 
      kind: 'REF', 
      name: 'target', 
      target: 'ConnectedTarget', 
      many: false }],
  },
  { 
    name: 'ConnectedTarget', 
    component: '', 
    methods: [{
      name: 'receive',
      overloads: [{ args: [{ arg: 'message', t: 'string' }] }] }],
    relations: [] },
  { 
    name: 'CallableProperty', 
    component: '', 
    methods: [{
      name: 'callback',
      overloads: [{ args: [{ arg: '+RW', t: '() => void' }] }] }],
    relations: [] },
  { 
    name: 'UnconnectedPartial', 
    component: '', 
    methods: [], 
    relations: [], 
    state: 'partial' },
]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'places plain data and unconnected partial class boxes at the bottom',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/07 00:00', text: 'Add a visual test that plain-data classes without callable members and partial classes without connectors are laid out below behavior-bearing classes.' },
    ],
  },
};

export function registerDataAndUnconnectedPartialAtBottomCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(LAYOUT_CLASSES);
    const classesRequest: Promise<Response> = page.waitForResponse((response: Response) =>
      new URL(response.url()).pathname.endsWith('/getClasses') && response.status() === 200);
    await page.reload();
    await classesRequest;
    await page.locator('.canvas [data-class-name="UnconnectedPartial"]').waitFor({ state: 'visible' });

    const connectedBehaviorTop: number = await classBoxTop('ConnectedBehavior');
    const connectedTargetTop: number = await classBoxTop('ConnectedTarget');
    const callablePropertyTop: number = await classBoxTop('CallableProperty');
    const plainDataTop: number = await classBoxTop('PlainData');
    const partialTop: number = await classBoxTop('UnconnectedPartial');
    const lastBehaviorTop: number = Math.max(connectedBehaviorTop, connectedTargetTop, callablePropertyTop);
    const plainDataSeparation: number = plainDataTop - lastBehaviorTop;
    const plainDataHasRequiredSeparation: boolean = plainDataSeparation >= 72;
    const plainDataSeparationFailureMessage: string = `plain-data class boxes should follow behavior-bearing boxes with 72px separation; got ${String(plainDataSeparation)}px`;
    assert.ok(plainDataHasRequiredSeparation, plainDataSeparationFailureMessage);
    const partialSeparation: number = partialTop - lastBehaviorTop;
    const partialHasRequiredSeparation: boolean = partialSeparation >= 72;
    const partialSeparationFailureMessage: string = `unconnected partial class boxes should follow behavior-bearing boxes with 72px separation; got ${String(partialSeparation)}px`;
    assert.ok(partialHasRequiredSeparation, partialSeparationFailureMessage);
  });
}

async function classBoxTop(className: string): Promise<number> {
  return page.locator(`.canvas [data-class-name="${className}"]`).evaluate((element: Element) => {
    const box: Element = element.querySelector('rect[joint-selector="header"], rect[joint-selector="body"]') as Element;
    return box.getBoundingClientRect().top;
  });
}
