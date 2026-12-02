import { expect, it } from 'vitest';
import { buildSequenceDiagram, type TestSequenceDiagramT } from '../src/test-sequence';
import type { TestSequenceMessageT } from '../src/test-sequence';
import type { TestFlow } from '@codaigram/bridge-protocol/test-flow';

type TestCaseMetadataT = {
  readonly title: string;
  readonly testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration' | 'vscodeApiMock' | 'vscodeHostIntegration';
  readonly prompt: {
    readonly availability: string;
    readonly history: readonly { readonly when: string; readonly text: string }[];
  };
};

function expectedMessage(from: string, to: string, label: string, kind: 'call' | 'recursive' | 'return'): TestSequenceMessageT {
  return { from, to, label, kind } as TestSequenceMessageT;
}

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'preserves depth-first order and resolves recursive routes to their referenced participant',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/30 00:00', text: 'Update the client sequence diagram test fixture to use structured flow call metadata.' }],
  },
};

// UNTRUST-ALLOW-NULLISH: Synthetic calls in this pure sequence projection have no source module, so null accurately represents unavailable module metadata defined by the flow protocol.
const unknownModule: string | null = null;
// UNTRUST-ALLOW-NULLISH: Synthetic calls in this pure sequence projection have no declaring type, so null accurately represents unavailable class metadata defined by the flow protocol.
const unknownClass: string | null = null;

export function registerTestSequenceCase(): void {
  it(TEST_CASE_METADATA.title, () => {
    const flow: TestFlow = {
      testname: 'nested calls',
      calls: [{
        module: unknownModule,
        classOrInterface: unknownClass,
        object: unknownModule,
        singleton: false,
        calltype: 'function',
        call: 'load',
        parameters: [],
        'return-type': 'void',
        subcalls: [{
          module: unknownModule,
          classOrInterface: unknownClass,
          object: unknownModule,
          singleton: false,
          calltype: 'function',
          call: 'parse',
          parameters: [],
          'return-type': 'void',
          subcalls: [{
            module: unknownModule,
            classOrInterface: unknownClass,
            object: unknownModule,
            singleton: false,
            calltype: 'function',
            call: 'load',
            parameters: [],
            'return-type': 'void',
            recursiveCall: ['load'],
          }],
        }],
      }],
    } as unknown as TestFlow;
    const diagram: TestSequenceDiagramT = buildSequenceDiagram(flow);
    expect(diagram.participants).toEqual(['Test', 'load', 'parse']);
    expect(diagram.messages).toEqual([
      expectedMessage('Test', 'load', 'load', 'call'),
      expectedMessage('load', 'parse', 'parse', 'call'),
      expectedMessage('parse', 'load', 'load', 'recursive'),
      expectedMessage('load', 'parse', 'void', 'return'),
      expectedMessage('parse', 'load', 'void', 'return'),
      expectedMessage('load', 'Test', 'void', 'return'),
    ]);
  });

  it('uses the class or module as participant and object.method as the call label', () => {
    const flow: TestFlow = {
      testname: 'object method',
      calls: [{
        module: 'node:path',
        classOrInterface: 'PlatformPath',
        object: 'path',
        singleton: true,
        calltype: 'module',
        call: 'join',
        parameters: [{ name: 'paths', type: 'string[]' }],
        'return-type': 'string',
      }],
    } as unknown as TestFlow;
    const diagram: TestSequenceDiagramT = buildSequenceDiagram(flow);
    expect(diagram.participants).toEqual(['Test', 'PlatformPath']);
    expect(diagram.messages).toEqual([
      expectedMessage('Test', 'PlatformPath', 'path.join', 'call'),
      expectedMessage('PlatformPath', 'Test', 'string', 'return'),
    ]);
  });
}
