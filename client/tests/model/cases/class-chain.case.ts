import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { TestCaseMetadata } from '../../test-case-metadata';

const MOCK_PROJECT_CLASSES: readonly ClassDetailsT[] = [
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
];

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
    const chainNames: readonly string[] = chain.map((details: ClassDetailsT): string => details.name);
    const expectedChainNames: readonly string[] = [
      'AssigneeContract',
      'Task',
      'TaskContract',
      'ChildTask',
    ];
    expect(chainNames).toEqual(expectedChainNames);
  });
}
