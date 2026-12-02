import { expect, it } from 'vitest';
import { Model } from '../../../src/workspace-model';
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
  it(TEST_CASE_METADATA.title, () => {
    const callable: ClassDetails = {
      name: 'CallableObject',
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
    expect(Model.parse(Model.decompile(callable))).toEqual(callable);
  });
}
