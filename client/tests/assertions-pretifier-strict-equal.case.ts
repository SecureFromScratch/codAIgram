import { expect, test } from 'vitest';
import type { TestFlowCall } from '@codaigram/bridge-protocol/test-flow';
import { AssertionsPretifier } from '../src/assertions-pretifier/index';
import type { TestCaseMetadata } from './test-case-metadata';
import { NO_ASSERTION_OBJECT } from './assertion-test-support';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'prettifies node assert strictEqual with a quoted expected string',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/03 00:00', text: 'Prettify node:assert strictEqual with a named actual expression and quoted expected string, preserving the requested two spaces before the expected string.' }],
  },
};

export function registerStrictEqualPretifierCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const pretifier: AssertionsPretifier = new AssertionsPretifier();
    const assertion: TestFlowCall = {
      module: 'node:assert',
      classOrInterface: NO_ASSERTION_OBJECT,
      object: 'assert',
      singleton: true,
      calltype: 'module',
      call: 'strictEqual',
      line: 35,
      parameters: [
        {
          name: 'actual',
          type: 'unknown',
          value: 'discoveryError',
        },
        {
          name: 'expected',
          type: 'string',
          value: '"invalid_path"',
        },
      ],
      'return-type': 'void',
    };

    const formattedAssertion: string = pretifier.pretify(assertion);
    expect(formattedAssertion).toBe('discoveryError ===  "invalid_path"');
  });
}
