import { expect, test } from 'vitest';
import { buildSequenceDiagram, type TestSequenceDiagramT } from '../src/test-sequence/index';
import type { TestSequenceMessageT } from '../src/test-sequence/index';
import type { TestFlow } from '@codaigram/bridge-protocol/test-flow';

interface TestPromptHistoryEntry {
  readonly when: string;
  readonly text: string;
}

interface TestPromptMetadata {
  readonly availability: string;
  readonly history: readonly TestPromptHistoryEntry[];
}

interface TestCaseMetadata {
  readonly title: string;
  readonly testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  readonly prompt: TestPromptMetadata;
}

type TestCaseMetadataT = TestCaseMetadata;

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
  test(TEST_CASE_METADATA.title, () => {
    const flow: TestFlow = {
      testname: 'nested calls',
      testType: 'internalApi',
      calls: [{
        module: unknownModule,
        classOrInterface: unknownClass,
        object: unknownModule,
        singleton: false,
        calltype: 'function',
        call: 'load',
        parameters: [
            {
              name: 'input',
              type: 'string',
              value: {
                module: unknownModule,
                classOrInterface: unknownClass,
                object: unknownModule,
                singleton: false,
                calltype: 'function',
                call: 'parse',
                parameters: [
                  {
                    name: 'input',
                    type: 'string',
                    value: {
                      module: unknownModule,
                      classOrInterface: unknownClass,
                      object: unknownModule,
                      singleton: false,
                      calltype: 'function',
                      call: 'load',
                      parameters: [],
                      'return-type': 'void',
                      recursiveCall: ['load'],
                    },
                  },
                ],
                'return-type': 'void',
              },
            },
          ],
        'return-type': 'void',
      }],
    } as unknown as TestFlow;
    const diagram: TestSequenceDiagramT = buildSequenceDiagram(flow);
    const nestedCallParticipants: readonly string[] = ['Test', 'load', 'parse'];
    const nestedCallMessages: readonly TestSequenceMessageT[] = [
      expectedMessage('Test', 'load', 'load(...)', 'call'),
      expectedMessage('load', 'parse', 'parse(...)', 'call'),
      expectedMessage('parse', 'load', 'load()', 'recursive'),
      expectedMessage('load', 'parse', 'void', 'return'),
      expectedMessage('parse', 'load', 'void', 'return'),
      expectedMessage('load', 'Test', 'void', 'return'),
    ];
    expect(diagram.participants).toEqual(nestedCallParticipants);
    expect(diagram.messages).toEqual(nestedCallMessages);
    // Keep the second call-shape assertion in this registered case so the case module remains a single test entry.
    const objectMethodFlow: TestFlow = {
      testname: 'object method',
      testType: 'internalApi',
      calls: [{
        module: 'node:path',
        classOrInterface: 'PlatformPath',
        object: 'path',
        singleton: true,
        calltype: 'module',
        call: 'join',
        parameters: [
            {
              name: 'paths',
              type: 'string[]',
              value: "'source', 'index.ts'",
            },
          ],
        'return-type': 'string',
      }],
    } as unknown as TestFlow;
    const objectMethodDiagram: TestSequenceDiagramT = buildSequenceDiagram(objectMethodFlow);
    const objectMethodParticipants: readonly string[] = ['Test', 'PlatformPath'];
    const objectMethodMessages: readonly TestSequenceMessageT[] = [
      expectedMessage('Test', 'PlatformPath', "join('source', 'index.ts')", 'call'),
      expectedMessage('PlatformPath', 'Test', 'string', 'return'),
    ];
    expect(objectMethodDiagram.participants).toEqual(objectMethodParticipants);
    expect(objectMethodDiagram.messages).toEqual(objectMethodMessages);
  });
}
