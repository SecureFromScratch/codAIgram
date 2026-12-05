import * as assert from 'node:assert';
import type { RawData } from 'ws';
import { connectWebSocket, closeWebSocket } from './extension.helpers';
import type { BridgeApi, ConnectedWebSocket } from './extension.helpers';
import type { TestCaseMetadata } from '../testCaseMetadata';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'returns a generated flow from the selected workspace over the bridge',
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'Read a normal scanner flow sidecar inside the selected workspace and return its validated call tree through the extension WebSocket API.' },
    ],
  },
};

// UNTRUST-ALLOW-NULLISH: Scanner-generated free functions have no source module, so null accurately marks the unavailable module field in this test's structured flow metadata.
const unknownFlowModule: null = null;
// UNTRUST-ALLOW-NULLISH: Scanner-generated free functions have no declaring type, so null accurately marks the unavailable class field in this test's structured flow metadata.
const unknownFlowClass: null = null;
// UNTRUST-ALLOW-NULLISH: Scanner-generated free functions have no receiver object, so null accurately marks the unavailable object field in this test's structured flow metadata.
const unknownFlowObject: null = null;

function nextMessage(connection: ConnectedWebSocket): Promise<string> {
  return new Promise<string>((resolve) => connection.socket.once('message', (data: RawData) => resolve(data.toString())));
}

export function registerTestFlowResponseCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    const api: BridgeApi = getApi();
    const workspaceRoot: string | undefined = process.env.CODAIGRAM_BRIDGE_WORKSPACE_PROJECT_ROOT;
    assert.ok(workspaceRoot, 'the generated test-flow workspace is configured');
    const connection: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
    try {
      const parsedResult: unknown = JSON.parse(await connection.firstMessage);
      const expectedParsedResult: unknown = { version: 1, type: 'welcome' };
      assert.deepStrictEqual(parsedResult, expectedParsedResult);
      const responseText: Promise<string> = nextMessage(connection);
      connection.socket.send(JSON.stringify({
        version: 1,
        type: 'test-flow/get',
        id: 'sample-flow',
        projectName: 'mock-project',
        workFolders: [workspaceRoot],
        workspaceFolder: 'mock-project',
        filepath: 'cases/sample.case.flow.json',
        group: 'scanner',
        testName: 'scanner-generated-flow',
      }));

      const generatedFlowResponse: unknown = JSON.parse(await responseText);
      const expectedGeneratedFlowResponse: unknown = {
        version: 1,
        type: 'test_flow_response',
        id: 'sample-flow',
        projectName: 'mock-project',
        group: 'scanner',
        testName: 'scanner-generated-flow',
        flow: {
          testname: 'scanner-generated-flow',
          testType: 'internalApi',
          calls: [
            {
              module: unknownFlowModule,
              classOrInterface: unknownFlowClass,
              object: unknownFlowObject,
              singleton: false,
              calltype: 'function',
              call: 'parseDiagram',
              parameters: [
                {
                  name: 'input',
                  type: 'string',
                  value: {
                    module: unknownFlowModule,
                    classOrInterface: unknownFlowClass,
                    object: unknownFlowObject,
                    singleton: false,
                    calltype: 'function',
                    call: 'readClassDetails',
                    parameters: [],
                    'return-type': 'void',
                  },
                },
              ],
              'return-type': 'void',
            },
          ],
        },
      };
      assert.deepStrictEqual(generatedFlowResponse, expectedGeneratedFlowResponse);
    } finally {
      await closeWebSocket(connection.socket);
    }
  });
}
