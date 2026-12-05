import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import * as vscode from "vscode";
import type { BridgeApi, ConnectedWebSocket } from "./extension.helpers";
import { closeWebSocket, connectWebSocket, receiveMessages } from "./extension.helpers";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "bounds concurrent editor waits and keeps pings responsive",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Support bounded correlated editor waits, duplicates and concurrent pings." }]
  }
};

export function registerConcurrentEditorWaitsCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    const api: BridgeApi = getApi();
    const connection: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
    try {
      const parsedResult: unknown = JSON.parse(await connection.firstMessage);
      const expectedParsedResult: unknown = { version: 1, type: "welcome" };
      assert.deepStrictEqual(parsedResult, expectedParsedResult);
      const immediate: Promise<string[]> = receiveMessages(connection.socket, 2);
      for (let index: number = 0; index < 32; index += 1) {
        connection.socket.send(JSON.stringify({
          version: 1,
          type: "wait_for_active_editor_change",
          id: `wait-${index}`
        }));
      }
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "wait_for_active_editor_change",
        id: "overflow"
      }));
      connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "check" }));
      const mappedItems: unknown = (await immediate).map((message: string): unknown => JSON.parse(message));
      const expectedMappedItems: unknown = [
        {
          version: 1,
          type: "error",
          id: "overflow",
          code: "too_many_pending_requests"
        },
        { version: 1, type: "pong", id: "check" }
      ];
      assert.deepStrictEqual(mappedItems, expectedMappedItems);
      const eventAndResponses: Promise<string[]> = receiveMessages(connection.socket, 33);
      const document: vscode.TextDocument = await vscode.workspace.openTextDocument({ language: "plaintext" });
      await vscode.window.showTextDocument(document);
      const expected: unknown[] = [{
        version: 1,
        type: "active_editor_changed",
        hasActiveEditor: true
      }];
      for (let index: number = 0; index < 32; index += 1) {
        expected.push({
          version: 1,
          type: "active_editor_change",
          id: `wait-${index}`,
          hasActiveEditor: true
        });
      }
      const editorChangeAndWaitResponses: unknown = (await eventAndResponses).map((message: string): unknown => JSON.parse(message));
      assert.deepStrictEqual(editorChangeAndWaitResponses, expected);
      const oldToken: string = api.token;
      const firstBarrier: Promise<string[]> = receiveMessages(connection.socket, 1);
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "wait_for_active_editor_change",
        id: "reused"
      }));
      connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "before-close" }));
      const barrierPingResponse: unknown = JSON.parse((await firstBarrier)[0]);
      const expectedBarrierPingResponse: unknown = { version: 1, type: "pong", id: "before-close" };
      assert.deepStrictEqual(barrierPingResponse, expectedBarrierPingResponse);
      await closeWebSocket(connection.socket);
      await vscode.commands.executeCommand("workbench.action.closeAllEditors");
      for (let attempt: number = 0; attempt < 40 && api.token === oldToken; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.notStrictEqual(api.token, oldToken);
      const reconnected: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
      try {
        const parsedResult: unknown = JSON.parse(await reconnected.firstMessage);
        const expectedParsedResult: unknown = { version: 1, type: "welcome" };
        assert.deepStrictEqual(parsedResult, expectedParsedResult);
        const secondBarrier: Promise<string[]> = receiveMessages(reconnected.socket, 1);
        reconnected.socket.send(JSON.stringify({
          version: 1,
          type: "wait_for_active_editor_change",
          id: "reused"
        }));
        reconnected.socket.send(JSON.stringify({ version: 1, type: "ping", id: "after-close" }));
        const barrierPingResponse: unknown = JSON.parse((await secondBarrier)[0]);
        const expectedBarrierPingResponse: unknown = { version: 1, type: "pong", id: "after-close" };
        assert.deepStrictEqual(barrierPingResponse, expectedBarrierPingResponse);;
        const reconnectedResponses: Promise<string[]> = receiveMessages(reconnected.socket, 2);
        await vscode.window.showTextDocument(document);
        const mappedItems: unknown = (await reconnectedResponses).map((message: string): unknown => JSON.parse(message));
        const expectedMappedItems: unknown = [
          {
            version: 1,
            type: "active_editor_changed",
            hasActiveEditor: true
          },
          {
            version: 1,
            type: "active_editor_change",
            id: "reused",
            hasActiveEditor: true
          }
        ];
        assert.deepStrictEqual(mappedItems, expectedMappedItems);;
      } finally {
        await closeWebSocket(reconnected.socket);
      }
    } finally {
      await closeWebSocket(connection.socket);
      await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    }
  });
}
