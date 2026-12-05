import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import * as vscode from "vscode";
import type { BridgeApi, ConnectedWebSocket } from "./extension.helpers";
import { closeWebSocket, connectWebSocket, receiveMessages } from "./extension.helpers";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "notifies an authenticated client of active editor presence changes",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Send unsolicited active editor presence notifications and clean up listeners at disconnect." }]
  }
};

function nextNotification(connection: ConnectedWebSocket): Promise<string> {
  return receiveMessages(connection.socket, 1, 3_000).then(firstMessage);
}

function firstMessage(messages: string[]): string {
  return messages[0] ?? "";
}

export function registerActiveEditorNotificationCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    const api: BridgeApi = getApi();
    const connection: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
    try {
      const parsedResult: unknown = JSON.parse(await connection.firstMessage);
      const expectedParsedResult: unknown = { version: 1, type: "welcome" };
      assert.deepStrictEqual(parsedResult, expectedParsedResult);
      const opened: Promise<string> = nextNotification(connection);
      const document: vscode.TextDocument = await vscode.workspace.openTextDocument({ language: "plaintext" });
      await vscode.window.showTextDocument(document);
      const openedEditorNotification: unknown = JSON.parse(await opened);
      const expectedOpenedEditorNotification: unknown = {
        version: 1,
        type: "active_editor_changed",
        hasActiveEditor: true
      };
      assert.deepStrictEqual(openedEditorNotification, expectedOpenedEditorNotification);
      const closed: Promise<string> = nextNotification(connection);
      await vscode.commands.executeCommand("workbench.action.closeAllEditors");
      const closedEditorNotification: unknown = JSON.parse(await closed);
      const expectedClosedEditorNotification: unknown = {
        version: 1,
        type: "active_editor_changed",
        hasActiveEditor: false
      };
      assert.deepStrictEqual(closedEditorNotification, expectedClosedEditorNotification);
    } finally {
      await closeWebSocket(connection.socket);
      await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    }
  });
}
