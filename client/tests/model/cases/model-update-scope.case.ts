import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { ClassDetails } from '@codaigram/shared/class-types';
import type { TestCaseMetadataT } from '../../test-case-metadata';

const CLASS_A: ClassDetails = { name: 'A', component: '', methods: [], relations: [] };

const CLASS_B: ClassDetails = { name: 'B', component: '', methods: [], relations: [] };

const UPDATED_CLASS_A: ClassDetails = { name: 'A', component: '', usage: 'dto', methods: [], relations: [] };

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'updates supplied classes and notifies matching subscribers only',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Check partial model updates preserve other classes and notify filtered listeners.',
    history: [],
  },
};

export function registerModelUpdateScopeCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const model: Model = new Model();
    model.current.initClasses([CLASS_A, CLASS_B]);
    const received: string[] = [];
    model.current.subscribe(['A'], (change) => received.push(change.classId));

    model.current.updateClasses([UPDATED_CLASS_A]);

    const hasClassA: boolean = model.current.current.has('A');
    const hasClassB: boolean = model.current.current.has('B');
    const updatedClassA: ClassDetails | undefined = model.current.current.get('A');
    const updatedClassAUsage: string | undefined = updatedClassA?.usage;
    const expectedReceivedClasses: readonly string[] = ['A'];
    expect(hasClassA).toBe(true);
    expect(hasClassB).toBe(true);
    expect(updatedClassAUsage).toBe('dto');
    expect(received).toEqual(expectedReceivedClasses);
  });
}
