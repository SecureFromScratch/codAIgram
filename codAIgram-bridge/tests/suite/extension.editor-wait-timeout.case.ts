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
      const parsedResult: unknown = JSON.parse(await connection.firstMessage);
      const expectedParsedResult: unknown = { version: 1, type: "welcome" };
      assert.deepStrictEqual(parsedResult, expectedParsedResult);
      const response: Promise<string[]> = receiveMessages(connection.socket, 1, 38_000);
      const started: number = Date.now();
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "wait_for_active_editor_change",
        id: "timeout-id"
      }));
      const waitTimeoutErrorResponse: unknown = JSON.parse((await response)[0]);
      const expectedWaitTimeoutErrorResponse: unknown = {
        version: 1,
        type: "error",
        id: "timeout-id",
        code: "request_timeout"
      };
      assert.deepStrictEqual(waitTimeoutErrorResponse, expectedWaitTimeoutErrorResponse);
      const NowMatchesConditionMatchesCondition: unknown = Date.now() - started >= 29_000;
      assert.ok(NowMatchesConditionMatchesCondition, "Production timeout must not fire early.");
      const lateCancellation: Promise<string[]> = receiveMessages(connection.socket, 1, 3_000);
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "cancel",
        id: "too-late",
        targetId: "timeout-id"
      }));
      const lateCancellationErrorResponse: unknown = JSON.parse((await lateCancellation)[0]);
      const expectedLateCancellationErrorResponse: unknown = {
        version: 1,
        type: "error",
        id: "too-late",
        code: "request_not_pending"
      };
      assert.deepStrictEqual(lateCancellationErrorResponse, expectedLateCancellationErrorResponse);
      const barrier: Promise<string[]> = receiveMessages(connection.socket, 1, 3_000);
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "wait_for_active_editor_change",
        id: "timeout-id"
      }));
      connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "after-timeout" }));
      const reusedRequestPingResponse: unknown = JSON.parse((await barrier)[0]);
      const expectedReusedRequestPingResponse: unknown = { version: 1, type: "pong", id: "after-timeout" };
      assert.deepStrictEqual(reusedRequestPingResponse, expectedReusedRequestPingResponse);
      const cancellation: Promise<string[]> = receiveMessages(connection.socket, 2, 3_000);
      connection.socket.send(JSON.stringify({
        version: 1,
        type: "cancel",
        id: "cancel-reused",
        targetId: "timeout-id"
      }));
      const mappedItems: unknown = (await cancellation).map((message: string): unknown => JSON.parse(message));
      const expectedMappedItems: unknown = [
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
      assert.deepStrictEqual(mappedItems, expectedMappedItems);;
    } finally {
      await closeWebSocket(connection.socket);
    }
  });
}
