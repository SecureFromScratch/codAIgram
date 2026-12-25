import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator } from 'playwright';
import { page, setVisualClasses } from '../../test-support.js';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import { onlyForTests } from '@codaigram/shared/class-types';


interface ClassChainApplication {
  readonly getClassChain?: (name: string) => readonly ClassDetailsT[];
}

interface ClassChainWindow extends Window {
  readonly __app?: ClassChainApplication;
}

function extractedServerTestCallback043(): string[] {
  const app: ClassChainApplication | undefined = (window as ClassChainWindow).__app;
  return app?.getClassChain?.('AssigneeContract').map((details) : string => details.name.exposeUnchecked()) ?? [];
}



const MOCK_PROJECT_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: 'Task',
    component: '',
    methods: [],
    relations: [
      {
        kind: 'REF' as const,
        name: 'contract',
        target: 'TaskContract',
        many: false },
      {
        kind: 'OWNS' as const,
        name: 'children',
        target: 'ChildTask',
        many: true },
      {
        kind: 'REF' as const,
        name: 'assignees',
        target: 'AssigneeContract',
        many: true },
    ],
  },
  {
    name: 'TaskContract',
    component: '',
    methods: [],
    relations: [{
      kind: 'REF' as const,
      name: 'task',
      target: 'Task',
      many: false }],
  },
  {
    name: 'ChildTask',
    component: '',
    methods: [],
    relations: []
  },
  {
    name: 'AssigneeContract',
    component: '',
    methods: [],
    relations: []
  },
  {
    name: 'Unrelated',
    component: '',
    methods: [],
    relations: []
  },
]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows the full connected chain when the selected class has only incoming relations',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/25 00:00', text: 'Add a visual test for Show Chain starting at a mock-project class that is only connected by incoming relations. Verify the selected class is first and every connected class appears.' },
    ],
  },
};

export function registerShowChainIncomingOnlyCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(MOCK_PROJECT_CLASSES);
    await page.reload();
    const selectedClass: Locator = page.locator('[data-class-name="AssigneeContract"]');
    await selectedClass.waitFor();

    const namesFromModel: string[] = await page.evaluate(extractedServerTestCallback043);
    const expectedChainedClassNames: string[] = ['AssigneeContract', 'Task', 'TaskContract', 'ChildTask'];
    assert.deepEqual(namesFromModel, expectedChainedClassNames);

    await selectedClass.click({ button: 'right' });
    const menu: Locator = page.getByRole('menu', { name: 'Class actions' });
    await menu.waitFor();
    await menu.getByRole('menuitem', { name: 'Edit chain' }).click();

    await page.waitForFunction(() => document.querySelector('.cm-content')?.textContent?.includes('TaskContract') === true);
    const editorLines: string[] = await page.locator('.cm-line').allTextContents();
    const displayedClasses: string[] = editorLines
      .map((line: string) : string => line.trim())
      .filter((line: string) : unknown => ['AssigneeContract', 'Task', 'TaskContract', 'ChildTask', 'Unrelated'].includes(line));
    assert.equal(displayedClasses[0], 'AssigneeContract');
    const displayedClassNameSet: Set<string> = new Set(displayedClasses);
    const expectedDisplayedClassNameSet: Set<string> = new Set(['AssigneeContract', 'Task', 'TaskContract', 'ChildTask']);
    assert.deepEqual(displayedClassNameSet, expectedDisplayedClassNameSet);
  });
}
