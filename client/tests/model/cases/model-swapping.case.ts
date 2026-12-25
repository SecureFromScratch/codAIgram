import { expect, test } from 'vitest';
import { type ClassWorkspaceModel } from '../../../src/class-model/index';
import { Model } from '../../../src/model-current/index';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { TestCaseMetadata } from '../../test-case-metadata';
import { parseClassDetailsFixture } from '../class-details-fixtures';

const CLASS_A: ClassDetailsT = parseClassDetailsFixture({ name: 'A', component: '', methods: [], relations: [] });

const CLASS_B: ClassDetailsT = parseClassDetailsFixture({ name: 'B', component: '', methods: [], relations: [] });

export const TEST_CASE_METADATA: TestCaseMetadata = {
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
    const original: ClassWorkspaceModel = model.current;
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
