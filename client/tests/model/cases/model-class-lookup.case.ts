import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { Result } from 'neverthrow';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { TestCaseMetadata } from '../../test-case-metadata';
import { parseClassDetailsFixture } from '../class-details-fixtures';

const CLASS_A: ClassDetailsT = parseClassDetailsFixture({ name: 'A', component: '', methods: [], relations: [] });

export const TEST_CASE_METADATA: TestCaseMetadata = {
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

    const found: Result<ClassDetailsT, Error> = model.current.tryGetModel('A');
    expect(found.isOk()).toBe(true);
    const storedClass: ClassDetailsT | undefined = model.current.current.get('A');
    if (found.isOk()) expect(found.value).toBe(storedClass);
    const missingClassResult: Result<ClassDetailsT, Error> = model.current.tryGetModel('Missing');
    const missingClassIsError: boolean = missingClassResult.isErr();
    expect(missingClassIsError).toBe(true);
  });
}
