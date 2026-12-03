import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import type { BridgeApi, ConnectedWebSocket } from "./extension.helpers";
import { closeWebSocket, connectWebSocket, receiveMessages } from "./extension.helpers";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "processes consecutive requests in arrival order after invalid frames",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Preserve arrival order through asynchronous validation and dispatch." }]
  }
};

export function registerRequestOrderCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
        const api: BridgeApi = getApi();
        const connection: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
        try {
                        const assertionValue1: unknown = JSON.parse(await connection.firstMessage);
const assertionValue2: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue1, assertionValue2);
            const responses: Promise<string[]> = receiveMessages(connection.socket, 3);
            connection.socket.send("not json");
            connection.socket.send(Buffer.from("binary"));
            connection.socket.send(JSON.stringify({
              version: 1,
              type: "wait_for_active_editor_change",
              id: "ordered-wait"
            }));
            connection.socket.send(JSON.stringify({
              version: 1,
              type: "cancel",
              id: "ordered-cancel",
              targetId: "ordered-wait"
            }));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "ordered-ping" }));
                        const assertionValue3: unknown = (await responses).map((message: string): unknown => JSON.parse(message));
const assertionValue4: unknown = [
                {
                  version: 1,
                  type: "cancelled",
                  id: "ordered-cancel",
                  targetId: "ordered-wait"
                },
                {
                  version: 1,
                  type: "error",
                  id: "ordered-wait",
                  code: "request_cancelled"
                },
                { version: 1, type: "pong", id: "ordered-ping" }
            ];
assert.deepStrictEqual(assertionValue3, assertionValue4);
        } finally {
            await closeWebSocket(connection.socket);
        }
    });
}
