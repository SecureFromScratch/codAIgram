import { expect, test } from 'vitest';
import { type ClassWorkspaceModel } from '../../../src/class-model/index';
import { Model } from '../../../src/model-current/index';
import type { ClassDetails } from '@codaigram/shared/class-types';
import type { TestCaseMetadataT } from '../../test-case-metadata';

const CLASS_A: ClassDetails = { name: 'A', component: '', methods: [], relations: [] };

const CLASS_B: ClassDetails = { name: 'B', component: '', methods: [], relations: [] };

type ClassWorkspaceModelT = ClassWorkspaceModel;

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'keeps separately swappable model instances isolated',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Verify Model.current can be swapped without sharing the class inventory.',
    history: [],
  },
};

export function registerModelSwappingCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const model: Model = new Model();
    const original: ClassWorkspaceModelT = model.current;
    original.initClasses([CLASS_A]);

    model.current = new Model().current;
    model.current.initClasses([CLASS_B]);

    const originalHasClassA: boolean = original.current.has('A');
    const originalHasClassB: boolean = original.current.has('B');
    const replacementHasClassA: boolean = model.current.current.has('A');
    const replacementHasClassB: boolean = model.current.current.has('B');
    expect(originalHasClassA).toBe(true);
    expect(originalHasClassB).toBe(false);
    expect(replacementHasClassA).toBe(false);
    expect(replacementHasClassB).toBe(true);
  });
}
