import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import { parseClassDetailsFixtures } from '../class-details-fixtures';
import type { TestCaseMetadata } from '../../test-case-metadata';

const MOCK_PROJECT_CLASSES: readonly ClassDetailsT[] = parseClassDetailsFixtures([
  {
    name: 'Task',
    component: '',
    methods: [],
    relations: [
      {
        kind: 'REF',
        name: 'contract',
        target: 'TaskContract',
        many: false },
      {
        kind: 'OWNS',
        name: 'children',
        target: 'ChildTask',
        many: true },
      {
        kind: 'REF',
        name: 'assignees',
        target: 'AssigneeContract',
        many: true },
    ],
  },
  {
    name: 'TaskContract',
    component: '',
    methods: [],
    relations: [{ kind: 'REF', name: 'task', target: 'Task', many: false }],
  },
  {
    name: 'ChildTask',
    component: '',
    methods: [],
    relations: [],
  },
  {
    name: 'AssigneeContract',
    component: '',
    methods: [],
    relations: [],
  },
  {
    name: 'Unrelated',
    component: '',
    methods: [],
    relations: [],
  },
]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'gets the connected mock-project class chain when starting at an incoming-only class',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify the model class chain from an incoming-only class includes its connected project classes.' }],
  },
};

export function registerClassChainCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const model: Model = new Model();
    model.current.initClasses(MOCK_PROJECT_CLASSES);
    const chain: readonly ClassDetailsT[] = model.current.getClassChain('AssigneeContract');
    const chainNames: readonly CodingIdentifier[] = chain.map((details: ClassDetailsT): CodingIdentifier => details.name);
    const expectedChainNames: readonly CodingIdentifier[] = [
      new CodingIdentifier('AssigneeContract'),
      new CodingIdentifier('Task'),
      new CodingIdentifier('TaskContract'),
      new CodingIdentifier('ChildTask'),
    ];
    expect(chainNames).toEqual(expectedChainNames);
  });
}
