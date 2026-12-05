import * as assert from 'node:assert';
import type { RawData } from 'ws';
import { connectWebSocket, closeWebSocket } from './extension.helpers';
import type { BridgeApi, ConnectedWebSocket } from './extension.helpers';

export interface TestFlowRequest {
  readonly id: string;
  readonly workFolders: readonly string[];
  readonly workspaceFolder: string;
  readonly filepath: string;
  readonly testName: string;
};

function nextMessage(connection: ConnectedWebSocket): Promise<string> {
  return new Promise<string>((resolve) => connection.socket.once('message', (data: RawData) => resolve(data.toString())));
}

export async function requestTestFlow(api: BridgeApi, request: TestFlowRequest): Promise<unknown> {
  const connection: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
  try {
    const receivedWelcomeMessage: unknown = JSON.parse(await connection.firstMessage);
    const expectedWelcomeMessage: unknown = { version: 1, type: 'welcome' };
    assert.deepStrictEqual(receivedWelcomeMessage, expectedWelcomeMessage);
    const responseText: Promise<string> = nextMessage(connection);
    connection.socket.send(JSON.stringify({
      version: 1,
      type: 'test-flow/get',
      id: request.id,
      projectName: 'mock-project',
      workFolders: request.workFolders,
      workspaceFolder: request.workspaceFolder,
      filepath: request.filepath,
      group: 'scanner',
      testName: request.testName,
    }));
    return JSON.parse(await responseText) as unknown;
  } finally {
    await closeWebSocket(connection.socket);
  }
}
