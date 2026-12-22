import assert from 'node:assert/strict';
import type { Result } from 'neverthrow';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import { FileName } from '@codaigram/shared/file-and-path';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const OWNER_CLASS_NAME: string = 'OrphanCheckOwner';
const UNION_ROOT_NAME: string = 'OrphanCheckUnionRoot';
const COMPONENT_NAME: FileName = new FileName('orphan-check');
const CONNECTED_TARGET_NAME: string = 'OrphanCheckConnectedTarget';
const STANDALONE_CLASS_NAME: string = 'OrphanCheckStandaloneBehavior';
const EMPTY_ORPHAN_NAME: string = 'OrphanCheckEmptyType';
type ModelMembershipT = 'present' | 'missing';

const CLASS_DETAILS: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: UNION_ROOT_NAME,
    component: COMPONENT_NAME,
    methods: [],
    relations: [],
    state: 'union',
    aliasType: ['FirstVariant', 'SecondVariant'],
  },
  {
    name: OWNER_CLASS_NAME,
    component: COMPONENT_NAME,
    methods: [{ name: 'connect', overloads: [{ args: [] }] }],
    relations: [{ 
      kind: 'REF', 
      name: 'target', 
      target: CONNECTED_TARGET_NAME, 
      many: false }],
  },
  {
    name: CONNECTED_TARGET_NAME,
    component: COMPONENT_NAME,
    methods: [],
    relations: [],
    state: 'partial',
  },
  {
    name: STANDALONE_CLASS_NAME,
    component: COMPONENT_NAME,
    methods: [{ name: 'execute', overloads: [{ args: [] }] }],
    relations: [],
  },
  {
    name: EMPTY_ORPHAN_NAME,
    component: COMPONENT_NAME,
    methods: [],
    relations: [],
  },
]);

interface RenderedClassBoxState {
  readonly name: string;
  readonly modelMembership: ModelMembershipT;
}

interface ModelHooks {
  tryGetModel(name: string): Result<unknown, Error>;
  selectClass(name: string): void;
}

function readRenderedClassBoxStates(elements: Element[]): RenderedClassBoxState[] {
  const model: ModelHooks | undefined = (window as Window & { __app?: ModelHooks }).__app;
  const classBoxes: RenderedClassBoxState[] = [];
  for (const element of elements) {
    const name: string = element.getAttribute('data-class-name') ?? '';
    const modelMembership: ModelMembershipT = name !== '' && (model?.tryGetModel(name).isOk() ?? false) ? 'present' : 'missing';
    classBoxes.push({ name, modelMembership });
  }
  return classBoxes;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'renders no classbox orphaned from the active in-memory model',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/08 00:00', text: 'Add a visual test that catches leftover classboxes that no longer belong to the active in-memory model, including name-only boxes. Keep connected, standalone behavior-bearing, and empty class definitions in the fixture so valid disconnected classes are not mistaken for stale graph artifacts.', },
      { when: '2026/12/08 00:00', text: 'The first fixture treated an explicitly supplied empty class as an orphan. Existing inventory tests show that valid class details, even when empty and disconnected, are rendered. Test the actual orphan condition instead: every rendered box must map to a current model entry, and names must not be duplicated.', },
      { when: '2026/12/08 14:10', text: 'Trace an unnamed union-shaped graph box that shows an empty tooltip and no context menu. Assert every rendered JointJS node has a class name and maps to the in-memory model; this catches a duplicate root placeholder omitted by the prior selector.', },
    ],
  },
};

export function registerNoOrphanEmptyClassBoxesCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASS_DETAILS);
    await page.reload();
    const componentSelector: Locator = page.getByRole('combobox', { name: 'Current component' });
    await componentSelector.selectOption('orphan-check');
    await page.waitForFunction(() => typeof (window as Window & { __app?: { selectClass?: unknown } }).__app?.selectClass === 'function');
    await page.evaluate((className: string) => {
      const model: ModelHooks | undefined = (window as Window & { __app?: ModelHooks }).__app;
      model?.selectClass(className);
    }, UNION_ROOT_NAME);
    await page.waitForFunction((className: string) => document.querySelector('.cm-content')?.textContent?.trim() === className, UNION_ROOT_NAME);
    await page.locator(`.canvas [data-class-name="${UNION_ROOT_NAME}"]`).waitFor({ state: 'visible' });

    const connectedTarget: Locator = page.locator(`.canvas [data-class-name="${CONNECTED_TARGET_NAME}"]`);
    const standaloneClass: Locator = page.locator(`.canvas [data-class-name="${STANDALONE_CLASS_NAME}"]`);
    await connectedTarget.waitFor({ state: 'visible' });
    await standaloneClass.waitFor({ state: 'visible' });

    const classBoxes: RenderedClassBoxState[] = await page.locator('.canvas .joint-cell.joint-element').evaluateAll(readRenderedClassBoxStates);

    const unnamedBoxes: RenderedClassBoxState[] = classBoxes.filter((box: RenderedClassBoxState): boolean => box.name === '');
    const classBoxesDetails: string = JSON.stringify(classBoxes);
    const unnamedBoxesFailureMessage: string = `Every rendered graph node must have a model-backed class name: ${classBoxesDetails}.`;
    assert.deepEqual(unnamedBoxes, [], unnamedBoxesFailureMessage);
    const boxesWithoutModel: RenderedClassBoxState[] = classBoxes.filter((box: RenderedClassBoxState) : boolean => box.modelMembership === 'missing');
    const boxesWithoutModelFailureMessage: string = `Every classbox must come from the active model: ${classBoxesDetails}.`;
    assert.deepEqual(boxesWithoutModel, [], boxesWithoutModelFailureMessage);
    const classBoxNames: string[] = classBoxes.map((box: RenderedClassBoxState): string => box.name).filter((name: string): boolean => name !== '');
    const duplicatedClassBoxNames: string[] = classBoxNames.filter((name: string, index: number) : boolean => classBoxNames.indexOf(name) !== index);
    const duplicatedClassBoxNamesFailureMessage: string = `A graph must not retain a duplicate classbox: ${JSON.stringify(duplicatedClassBoxNames)} among ${classBoxesDetails}.`;
    assert.deepEqual(
      duplicatedClassBoxNames,
      [],
      duplicatedClassBoxNamesFailureMessage,
    );
  });
}
