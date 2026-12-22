import { expect, test } from 'vitest';
import type { TestFlowCall } from '@codaigram/bridge-protocol/test-flow';
import { AssertionsPretifier } from '../src/assertions-pretifier/index';
import type { TestCaseMetadata } from './test-case-metadata';
import { NO_ASSERTION_OBJECT } from './assertion-test-support';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'prettifies node assert deepStrictEqual array expressions as strict equality',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/03 00:00', text: 'Prettify node:assert deepStrictEqual with array-expression actual and expected values as a strict equality expression.' }],
  },
};

export function registerDeepStrictEqualPretifierCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const pretifier: AssertionsPretifier = new AssertionsPretifier();
    const assertion: TestFlowCall = {
      module: 'node:assert',
      classOrInterface: NO_ASSERTION_OBJECT,
      object: 'assert',
      singleton: true,
      calltype: 'indirect',
      call: 'deepStrictEqual',
      line: 24,
      parameters: [
        { name: 'actual', type: 'unknown', value: '[]' },
        {
          name: 'expected',
          type: 'unknown',
          value: '["unexpected_exit"]',
        },
      ],
      'return-type': 'void',
    };

    const formattedAssertion: string = pretifier.pretify(assertion);
    expect(formattedAssertion).toBe('[] === ["unexpected_exit"]');
  });
}
