import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import { onlyForTests, type ClassDetailsT } from '@codaigram/shared/class-types';
import type { TestCaseMetadata } from '../../test-case-metadata';

const DELEGATE: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
  name: 'BridgeSocketFactory',
  component: '',
  state: 'delegate',
  methods: [{
    name: '',
    overloads: [
      {
        args: [
          { arg: '+RET', t: 'BridgeSocket' },
          { arg: 'url', t: 'string' },
          { arg: 'origin', t: 'string' },
        ],
      },
      {
        args: [
          { arg: '+RET', t: 'BridgeSocket' },
          { arg: 'url', t: 'URL' },
        ],
      },
      ],
  }],
  relations: [],
});

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'preserves delegate signature through DSL decompile and parse',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/25 00:00', text: 'Add a model test proving delegate state, the unnamed argument overload, and return type survive converting to DSL and parsing it back.' },
    ],
  },
};

export function registerDelegateRoundtripCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const parsed: ClassDetailsT | Error = Model.parse(Model.decompile(DELEGATE));
    expect(parsed).toEqual(DELEGATE);
  });
}
