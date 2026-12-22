import { expect, test } from 'vitest';
import type { TestFlowCall } from '@codaigram/bridge-protocol/test-flow';
import { AssertionsPretifier } from '../src/assertions-pretifier/index';
import type { TestCaseMetadata } from './test-case-metadata';
import { NO_ASSERTION_OBJECT } from './assertion-test-support';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'recognizes and prettifies common assertion call shapes',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/02 00:00', text: 'Recognize assertion calls from their receiver and call name, including assert, expect, and common test assertion libraries.' },
      { when: '2026/12/03 00:00', text: 'Prettify an assert call by showing the actual expression being asserted, including a nested call stored as a one-element value array.' },
      { when: '2026/12/03 00:00', text: 'Prettify assert.ok by returning its first value parameter when that parameter is a source-expression string.' },
      { when: '2026/12/03 00:00', text: 'Prettify node:assert/strict equal checks with a numeric expected value as an explicit strict equality expression.' },
      { when: '2026/12/03 00:00', text: 'Prettify an assert.equal check whose actual value contains a nested _unsafeUnwrap call as a property equality.' },
      { when: '2026/12/03 00:00', text: 'Represent property access as a flow node so the prettifier can omit _unsafeUnwrap() and display scoped.projectName.' },
    ],
  },
};

interface AssertionCallCase {
  readonly receiver: string | typeof NO_ASSERTION_OBJECT;
  readonly call: string;
  readonly assertion: 'yes' | 'no';
}

export function registerAssertionsPretifierCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const pretifier: AssertionsPretifier = new AssertionsPretifier();
    const cases: readonly AssertionCallCase[] = [
      { receiver: 'assert', call: 'equal', assertion: 'yes' },
      {
        receiver: 'assert',
        call: 'anyMethodName',
        assertion: 'yes',
      },
      { receiver: 'assert', call: '', assertion: 'yes' },
      {
        receiver: NO_ASSERTION_OBJECT,
        call: 'assert',
        assertion: 'yes',
      },
      {
        receiver: NO_ASSERTION_OBJECT,
        call: 'assertEqual',
        assertion: 'yes',
      },
      {
        receiver: NO_ASSERTION_OBJECT,
        call: 'expect',
        assertion: 'yes',
      },
      {
        receiver: NO_ASSERTION_OBJECT,
        call: 'strictEqual',
        assertion: 'yes',
      },
      {
        receiver: 'expect(value)',
        call: 'toEqual',
        assertion: 'yes',
      },
      {
        receiver: 'expect(value)',
        call: 'toHaveBeenCalledWith',
        assertion: 'yes',
      },
      {
        receiver: 'expect(value).to',
        call: 'equal',
        assertion: 'yes',
      },
      {
        receiver: 'value.should',
        call: 'deepEqual',
        assertion: 'yes',
      },
      {
        receiver: 'value.should.be',
        call: 'ok',
        assertion: 'yes',
      },
      {
        receiver: 'service',
        call: 'assertEqual',
        assertion: 'no',
      },
      {
        receiver: NO_ASSERTION_OBJECT,
        call: 'equals',
        assertion: 'no',
      },
      { receiver: 'service', call: 'expect', assertion: 'no' },
      { receiver: 'expect(value)', call: 'save', assertion: 'no' },
      { receiver: 'value.should', call: 'save', assertion: 'no' },
    ];

    for (const testCase of cases) {
      const recognizedAssertion: boolean = pretifier.isAssertion(testCase.receiver, testCase.call);
      const expectedRecognition: boolean = testCase.assertion === 'yes';
      expect(recognizedAssertion).toBe(expectedRecognition);
    }

    const assertion: TestFlowCall = {
      module: 'node:assert/strict',
      classOrInterface: NO_ASSERTION_OBJECT,
      object: 'assert',
      singleton: true,
      calltype: 'module',
      call: 'equal',
      line: 1,
      parameters: [
        {
          name: 'actual',
          type: 'unknown',
          value: {
            module: 'neverthrow',
            classOrInterface: 'Ok',
            object: 'missingProject',
            singleton: false,
            calltype: 'object',
            call: 'isErr',
            line: 1,
            parameters: [],
            'return-type': 'boolean',
          },
        },
        { name: 'expected', type: 'boolean', value: 'true' },
      ],
      'return-type': 'void',
    };

    const formattedAssertion: string = pretifier.pretify(assertion);
    expect(formattedAssertion).toBe('missingProject.isErr()');

    const okAssertion: TestFlowCall = {
      module: 'node:assert/strict',
      classOrInterface: NO_ASSERTION_OBJECT,
      object: 'assert',
      singleton: true,
      calltype: 'module',
      call: 'ok',
      line: 1,
      parameters: [
        {
          name: 'value',
          type: 'unknown',
          value: 'address && typeof address !== "string"',
        },
      ],
      'return-type': 'void',
    };

    const formattedOkAssertion: string = pretifier.pretify(okAssertion);
    expect(formattedOkAssertion).toBe('address && typeof address !== "string"');

    const statusAssertion: TestFlowCall = {
      module: 'node:assert/strict',
      classOrInterface: NO_ASSERTION_OBJECT,
      object: 'assert',
      singleton: true,
      calltype: 'module',
      call: 'equal',
      line: 1,
      parameters: [
        {
          name: 'actual',
          type: 'unknown',
          value: 'response.status',
        },
        { name: 'expected', type: 'T', value: '200' },
      ],
      'return-type': 'void',
    };

    const formattedStatusAssertion: string = pretifier.pretify(statusAssertion);
    expect(formattedStatusAssertion).toBe('response.status === 200');

    const workspaceProjectAssertion: TestFlowCall = {
      module: 'node:assert/strict',
      classOrInterface: NO_ASSERTION_OBJECT,
      object: 'assert',
      singleton: true,
      calltype: 'module',
      call: 'equal',
      line: 29,
      parameters: [
        {
          name: 'actual',
          type: 'unknown',
          value: {
            // UNTRUST-ALLOW-NULLISH: The property access is not scoped to a module, so the serialized flow fixture uses null to preserve the protocol's absent-module marker.
            module: null,
            // UNTRUST-ALLOW-NULLISH: The property access is not scoped to a class or interface, so the serialized fixture keeps the protocol's explicit null class marker.
            classOrInterface: null,
            object: {
              module: 'neverthrow',
              classOrInterface: 'Ok',
              object: 'scoped',
              singleton: false,
              calltype: 'object',
              call: '_unsafeUnwrap',
              line: 29,
              parameters: [],
              'return-type': 'WorkspaceSyncRequest',
            },
            singleton: false,
            calltype: 'prop',
            // UNTRUST-ALLOW-NULLISH: Property accesses have no method call name; this null sentinel distinguishes the property node from a method call in the flow fixture.
            call: null,
            property: 'projectName',
            line: 29,
            parameters: [],
            'return-type': 'string',
          },
        },
        { name: 'expected', type: 'string', value: '"project-one"' },
      ],
      'return-type': 'void',
    };

    const formattedWorkspaceProjectAssertion: string = pretifier.pretify(workspaceProjectAssertion);
    expect(formattedWorkspaceProjectAssertion).toBe('scoped.projectName === "project-one"');

  });
}
