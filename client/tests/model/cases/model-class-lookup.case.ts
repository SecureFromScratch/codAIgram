import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { Result } from 'neverthrow';
import type { ClassDetails } from '@codaigram/shared/class-types';
import type { TestCaseMetadataT } from '../../test-case-metadata';

const CLASS_A: ClassDetails = { name: 'A', component: '', methods: [], relations: [] };

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'looks up a class model from the current model by class name',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Verify tryGetModel returns a Result from Model.current for the requested class.',
    history: [],
  },
};

export function registerModelClassLookupCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const model: Model = new Model();
    model.current.initClasses([CLASS_A]);

    const found: Result<ClassDetails, Error> = model.current.tryGetModel('A');
    expect(found.isOk()).toBe(true);
    const storedClass: ClassDetails | undefined = model.current.current.get('A');
    if (found.isOk()) expect(found.value).toBe(storedClass);
    const missingClassResult: Result<ClassDetails, Error> = model.current.tryGetModel('Missing');
    const missingClassIsError: boolean = missingClassResult.isErr();
    expect(missingClassIsError).toBe(true);
  });
}
