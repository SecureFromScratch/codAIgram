import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import * as vscode from "vscode";
import type { BridgeApi, ConnectedWebSocket } from "./extension.helpers";
import { closeWebSocket, connectWebSocket, receiveMessages } from "./extension.helpers";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "cancels editor waits once without affecting other requests or connections",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Cancel pending editor waits with correlated acknowledgment, exactly once and connection isolation." }]
  }
};

interface ResponseWithId {
  readonly id: string;
}

function responsesById(messages: string[]): ResponseWithId[] {
  return messages.map((message: string): ResponseWithId => JSON.parse(message) as ResponseWithId).sort((left: ResponseWithId, right: ResponseWithId): number => left.id.localeCompare(right.id));
}

export function registerCancelEditorWaitCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    const api: BridgeApi = getApi();
    const connection: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
    try {
      const initialWelcomeMessage: unknown = JSON.parse(await connection.firstMessage);
      const expectedWelcomeMessage: unknown = { version: 1, type: "welcome" };
      assert.deepStrictEqual(initialWelcomeMessage, expectedWelcomeMessage);
      const invalidBarrier: Promise<string[]> = receiveMessages(connection.socket, 1);
      connection.socket.send(JSON.stringify({ version: 1, type: "cancel", id: "bad" }));
      connection.socket.send(JSON.stringify({ version: 1, type: "cancel", id: "bad", targetId: "" }));
      connection.socket.send(JSON.stringify({ version: 1, type: "cancel", id: "bad", targetId: 3 }));
      connection.socket.send(JSON.stringify({ version: 2, type: "cancel", id: "bad", targetId: "first" }));
      connection.socket.send(JSON.stringify({ version: 1, type: "cancel", id: "", targetId: "first" }));
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "cancel",
        id: "bad",
        targetId: "x".repeat(4097)
      }));
      connection.socket.send(Buffer.from('{"version":1,"type":"cancel","id":"bad","targetId":"first"}'));
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "cancel",
        id: "bad",
        targetId: "first",
        extra: true
      }));
      connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "invalid-barrier" }));
      const invalidBarrierPong: unknown = JSON.parse((await invalidBarrier)[0]);
      const expectedInvalidBarrierPong: unknown = { version: 1, type: "pong", id: "invalid-barrier" };
      assert.deepStrictEqual(invalidBarrierPong, expectedInvalidBarrierPong);
      const registrationBarrier: Promise<string[]> = receiveMessages(connection.socket, 1);
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "wait_for_active_editor_change",
        id: "first" }));
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "wait_for_active_editor_change",
        id: "second" }));
      connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "registered" }));
      const registeredBarrierPong: unknown = JSON.parse((await registrationBarrier)[0]);
      const expectedRegisteredBarrierPong: unknown = { version: 1, type: "pong", id: "registered" };
      assert.deepStrictEqual(registeredBarrierPong, expectedRegisteredBarrierPong);
      const cancellation: Promise<string[]> = receiveMessages(connection.socket, 2);
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "cancel",
        id: "cancel-one",
        targetId: "first" }));
      const mappedItems: unknown = (await cancellation).map((message: string): unknown => JSON.parse(message));
      const expectedMappedItems: unknown = [
        {
          version: 1,
          type: "cancelled",
          id: "cancel-one",
          targetId: "first" },
        {
          version: 1,
          type: "error",
          id: "first",
          code: "request_cancelled" }
      ];
      assert.deepStrictEqual(mappedItems, expectedMappedItems);
      const errors: Promise<string[]> = receiveMessages(connection.socket, 2);
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "cancel",
        id: "missing",
        targetId: "first" }));
      connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "still-open" }));
      const responsesAfterMissingCancellation: unknown = responsesById(await errors);
      const expectedResponsesAfterMissingCancellation: unknown = [
        {
          version: 1,
          type: "error",
          id: "missing",
          code: "request_not_pending" },
        { version: 1, type: "pong", id: "still-open" }
      ];
      assert.deepStrictEqual(responsesAfterMissingCancellation, expectedResponsesAfterMissingCancellation);
      const editorResponses: Promise<string[]> = receiveMessages(connection.socket, 2);
      const document: vscode.TextDocument = await vscode.workspace.openTextDocument({ language: "plaintext" });
      await vscode.window.showTextDocument(document);
      const editorChangeNotifications: unknown = (await editorResponses).map((message: string): unknown => JSON.parse(message));
      const expectedEditorChangeNotifications: unknown = [
        {
          version: 1,
          type: "active_editor_changed",
          hasActiveEditor: true },
        {
          version: 1,
          type: "active_editor_change",
          id: "second",
          hasActiveEditor: true }
      ];
      assert.deepStrictEqual(editorChangeNotifications, expectedEditorChangeNotifications);
      const completed: Promise<string[]> = receiveMessages(connection.socket, 2);
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "cancel",
        id: "late",
        targetId: "second" }));
      connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "after-event" }));
      const responsesAfterLateCancellation: unknown = responsesById(await completed);
      const expectedResponsesAfterLateCancellation: unknown = [
        { version: 1, type: "pong", id: "after-event" },
        {
          version: 1,
          type: "error",
          id: "late",
          code: "request_not_pending" }
      ];
      assert.deepStrictEqual(responsesAfterLateCancellation, expectedResponsesAfterLateCancellation);
      const oldToken: string = api.token;
      const oldBarrier: Promise<string[]> = receiveMessages(connection.socket, 1);
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "wait_for_active_editor_change",
        id: "orphan" }));
      connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "before-close" }));
      const pongBeforeDisconnect: unknown = JSON.parse((await oldBarrier)[0]);
      const expectedPongBeforeDisconnect: unknown = { version: 1, type: "pong", id: "before-close" };
      assert.deepStrictEqual(pongBeforeDisconnect, expectedPongBeforeDisconnect);
      await closeWebSocket(connection.socket);
      for (let attempt: number = 0; attempt < 40 && api.token === oldToken; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.notStrictEqual(api.token, oldToken);
      const next: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
      try {
        const reconnectedWelcomeMessage: unknown = JSON.parse(await next.firstMessage);
        const expectedReconnectedWelcomeMessage: unknown = { version: 1, type: "welcome" };
        assert.deepStrictEqual(reconnectedWelcomeMessage, expectedReconnectedWelcomeMessage);
        const isolation: Promise<string[]> = receiveMessages(next.socket, 2);
        next.socket.send(JSON.stringify({
          version: 1,
          type: "cancel",
          id: "new-connection",
          targetId: "orphan" }));
        next.socket.send(JSON.stringify({ version: 1, type: "ping", id: "isolation" }));
        const responsesOnNewConnection: unknown = responsesById(await isolation);
        const expectedResponsesOnNewConnection: unknown = [
          { version: 1, type: "pong", id: "isolation" },
          {
            version: 1,
            type: "error",
            id: "new-connection",
            code: "request_not_pending" }
        ];
        assert.deepStrictEqual(responsesOnNewConnection, expectedResponsesOnNewConnection);
      } finally {
        await closeWebSocket(next.socket);
      }
    } finally {
      await closeWebSocket(connection.socket);
      await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    }
  });
}
