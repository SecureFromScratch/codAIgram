import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { ClassDetails } from '@codaigram/shared/class-types';
import type { TestCaseMetadataT } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'roundtrips interface call signatures and same-name field/callable overloads',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify interface call signatures and same-name field/callable overloads survive DSL conversion.' }],
  },
};

export function registerCallableObjectRoundtripCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const callable: ClassDetails = {
      name: 'CallableObject',
      component: '',
      methods: [
        {
          name: '',
          overloads: [[{ arg: '+RET', t: 'string' }, { arg: 'value', t: 'number' }], [{ arg: '+RET', t: 'number' }, { arg: 'value', t: 'string' }]] },
        {
          name: 'value',
          overloads: [[{ arg: '+RO', t: 'string' }], [{ arg: '+RET', t: 'number' }, { arg: 'input', t: 'string' }]] },
      ],
      relations: [],
    };
    const callableDescription: string = Model.decompile(callable);
    const parsedCallable: ClassDetails | Error = Model.parse(callableDescription);
    expect(parsedCallable).toEqual(callable);
  });
}
