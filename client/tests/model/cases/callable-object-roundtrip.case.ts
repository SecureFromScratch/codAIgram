import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import { onlyForTests, type ClassDetailsT } from '@codaigram/shared/class-types';
import type { TestCaseMetadata } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'roundtrips interface call signatures and same-name field/callable overloads',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/26 00:00', text: 'Verify interface call signatures and same-name field/callable overloads survive DSL conversion.' }],
  },
};

export function registerCallableObjectRoundtripCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const callable: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
      name: 'CallableObject',
      component: '',
      methods: [
        {
          name: '',
          overloads: [
            {
              args: [
                { arg: '+RET', t: 'string' },
                { arg: 'value', t: 'number' },
              ],
            },
            {
              args: [
                { arg: '+RET', t: 'number' },
                { arg: 'value', t: 'string' },
              ],
            },
          ],
        },
        {
          name: 'value',
          overloads: [
            { args: [{ arg: '+RO', t: 'string' }] },
            {
              args: [
                { arg: '+RET', t: 'number' },
                { arg: 'input', t: 'string' },
              ],
            },
          ],
        },
      ],
      relations: [],
    });
    const callableDescription: string = Model.decompile(callable);
    const parsedCallable: ClassDetailsT | Error = Model.parse(callableDescription);
    expect(parsedCallable).toEqual(callable);
  });
}
