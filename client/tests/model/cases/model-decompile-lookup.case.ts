import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { Result } from 'neverthrow';
import type { TestCaseMetadata } from '../../test-case-metadata';
import { parseClassDetailsFixture } from '../class-details-fixtures';

const CLASS_A: ClassDetailsT = parseClassDetailsFixture({
  name: 'A',
  component: '',
  methods: [{
    name: 'run',
    overloads: [{ args: [{ arg: 'value', t: 'string' }] }],
  }],
  relations: [],
});

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'decompiles and retrieves a class through the current model API',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Verify Model.decompile and current.tryGetModel work with a stored class model.',
    history: [],
  },
};

export function registerModelDecompileLookupCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const model: Model = new Model();
    model.current.initClasses([CLASS_A]);
    const stored: Result<ClassDetailsT, Error> = model.current.tryGetModel('A');

    expect(stored.isOk()).toBe(true);
    if (stored.isOk()) expect(Model.decompile(stored.value)).toBe('A\n  run(value: string)');
    const missingClassResult: Result<ClassDetailsT, Error> = model.current.tryGetModel('Missing');
    const missingClassIsError: boolean = missingClassResult.isErr();
    expect(missingClassIsError).toBe(true);
  });
}
