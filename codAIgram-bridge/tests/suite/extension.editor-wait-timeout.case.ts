import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import type { BridgeApi, ConnectedWebSocket } from "./extension.helpers";
import { closeWebSocket, connectWebSocket, receiveMessages } from "./extension.helpers";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "times out an editor wait and allows its ID to be reused",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Verify the actual server wait timeout and reuse of an expired request ID." }]
  }
};

export function registerEditorWaitServerTimeoutCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async function () {
        this.timeout(45_000);
        const api: BridgeApi = getApi();
        const connection: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
        try {
                        const assertionValue1: unknown = JSON.parse(await connection.firstMessage);
const assertionValue2: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue1, assertionValue2);
            const response: Promise<string[]> = receiveMessages(connection.socket, 1, 38_000);
            const started: number = Date.now();
            connection.socket.send(JSON.stringify({
              version: 1,
              type: "wait_for_active_editor_change",
              id: "timeout-id"
            }));
                        const assertionValue3: unknown = JSON.parse((await response)[0]);
const assertionValue4: unknown = {
  version: 1,
  type: "error",
  id: "timeout-id",
  code: "request_timeout"
            };
assert.deepStrictEqual(assertionValue3, assertionValue4);
                        const assertionValue5: unknown = Date.now() - started >= 29_000;
assert.ok(assertionValue5, "Production timeout must not fire early.");
            const lateCancellation: Promise<string[]> = receiveMessages(connection.socket, 1, 3_000);
            connection.socket.send(JSON.stringify({
              version: 1,
              type: "cancel",
              id: "too-late",
              targetId: "timeout-id"
            }));
                        const assertionValue6: unknown = JSON.parse((await lateCancellation)[0]);
const assertionValue7: unknown = {
  version: 1,
  type: "error",
  id: "too-late",
  code: "request_not_pending"
            };
assert.deepStrictEqual(assertionValue6, assertionValue7);
            const barrier: Promise<string[]> = receiveMessages(connection.socket, 1, 3_000);
            connection.socket.send(JSON.stringify({
              version: 1,
              type: "wait_for_active_editor_change",
              id: "timeout-id"
            }));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "after-timeout" }));
                        const assertionValue8: unknown = JSON.parse((await barrier)[0]);
const assertionValue9: unknown = { version: 1, type: "pong", id: "after-timeout" };
assert.deepStrictEqual(assertionValue8, assertionValue9);
            const cancellation: Promise<string[]> = receiveMessages(connection.socket, 2, 3_000);
            connection.socket.send(JSON.stringify({
              version: 1,
              type: "cancel",
              id: "cancel-reused",
              targetId: "timeout-id"
            }));
                        const assertionValue10: unknown = (await cancellation).map((message: string): unknown => JSON.parse(message));
const assertionValue11: unknown = [
                {
                  version: 1,
                  type: "cancelled",
                  id: "cancel-reused",
                  targetId: "timeout-id"
                },
                {
                  version: 1,
                  type: "error",
                  id: "timeout-id",
                  code: "request_cancelled"
                }
            ];
assert.deepStrictEqual(assertionValue10, assertionValue11);;
        } finally {
            await closeWebSocket(connection.socket);
        }
    });
}
