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
                        const assertionValue1: unknown = JSON.parse(await connection.firstMessage);
const assertionValue2: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue1, assertionValue2);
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
                        const assertionValue3: unknown = JSON.parse((await invalidBarrier)[0]);
const assertionValue4: unknown = { version: 1, type: "pong", id: "invalid-barrier" };
assert.deepStrictEqual(assertionValue3, assertionValue4);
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
                        const assertionValue5: unknown = JSON.parse((await registrationBarrier)[0]);
const assertionValue6: unknown = { version: 1, type: "pong", id: "registered" };
assert.deepStrictEqual(assertionValue5, assertionValue6);
            const cancellation: Promise<string[]> = receiveMessages(connection.socket, 2);
            connection.socket.send(JSON.stringify({
              version: 1,
              type: "cancel",
              id: "cancel-one",
              targetId: "first" }));
                        const assertionValue7: unknown = (await cancellation).map((message: string): unknown => JSON.parse(message));
const assertionValue8: unknown = [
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
assert.deepStrictEqual(assertionValue7, assertionValue8);
            const errors: Promise<string[]> = receiveMessages(connection.socket, 2);
            connection.socket.send(JSON.stringify({
              version: 1,
              type: "cancel",
              id: "missing",
              targetId: "first" }));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "still-open" }));
                        const assertionValue9: unknown = responsesById(await errors);
const assertionValue10: unknown = [
                {
                  version: 1,
                  type: "error",
                  id: "missing",
                  code: "request_not_pending" },
                { version: 1, type: "pong", id: "still-open" }
            ];
assert.deepStrictEqual(assertionValue9, assertionValue10);
            const editorResponses: Promise<string[]> = receiveMessages(connection.socket, 2);
            const document: vscode.TextDocument = await vscode.workspace.openTextDocument({ language: "plaintext" });
            await vscode.window.showTextDocument(document);
                        const assertionValue11: unknown = (await editorResponses).map((message: string): unknown => JSON.parse(message));
const assertionValue12: unknown = [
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
assert.deepStrictEqual(assertionValue11, assertionValue12););
            const completed: Promise<string[]> = receiveMessages(connection.socket, 2);
            connection.socket.send(JSON.stringify({
              version: 1,
              type: "cancel",
              id: "late",
              targetId: "second" }));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "after-event" }));
                        const assertionValue13: unknown = responsesById(await completed);
const assertionValue14: unknown = [
                { version: 1, type: "pong", id: "after-event" },
                {
                  version: 1,
                  type: "error",
                  id: "late",
                  code: "request_not_pending" }
            ];
assert.deepStrictEqual(assertionValue13, assertionValue14););
            const oldToken: string = api.token;
            const oldBarrier: Promise<string[]> = receiveMessages(connection.socket, 1);
            connection.socket.send(JSON.stringify({
              version: 1,
              type: "wait_for_active_editor_change",
              id: "orphan" }));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "before-close" }));
                        const assertionValue15: unknown = JSON.parse((await oldBarrier)[0]);
const assertionValue16: unknown = { version: 1, type: "pong", id: "before-close" };
assert.deepStrictEqual(assertionValue15, assertionValue16););
            await closeWebSocket(connection.socket);
            for (let attempt: number = 0; attempt < 40 && api.token === oldToken; attempt += 1) {
                await new Promise((resolve) => setTimeout(resolve, 25));
            }
            assert.notStrictEqual(api.token, oldToken);
            const next: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
            try {
                                const assertionValue17: unknown = JSON.parse(await next.firstMessage);
const assertionValue18: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue17, assertionValue18););
                const isolation: Promise<string[]> = receiveMessages(next.socket, 2);
                next.socket.send(JSON.stringify({
                  version: 1,
                  type: "cancel",
                  id: "new-connection",
                  targetId: "orphan" }));
                next.socket.send(JSON.stringify({ version: 1, type: "ping", id: "isolation" }));
                                const assertionValue19: unknown = responsesById(await isolation);
const assertionValue20: unknown = [
                    { version: 1, type: "pong", id: "isolation" },
                    {
                      version: 1,
                      type: "error",
                      id: "new-connection",
                      code: "request_not_pending" }
                ];
assert.deepStrictEqual(assertionValue19, assertionValue20);
            } finally {
                await closeWebSocket(next.socket);
            }
        } finally {
            await closeWebSocket(connection.socket);
            await vscode.commands.executeCommand("workbench.action.closeAllEditors");
        }
    });
}
