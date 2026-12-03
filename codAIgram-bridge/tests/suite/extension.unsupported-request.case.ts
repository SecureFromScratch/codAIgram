import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import type NodeWebSocket from "ws";
import type { BridgeApi, ConnectedWebSocket } from "./extension.helpers";
import { closeWebSocket, connectWebSocket } from "./extension.helpers";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "returns a correlated error for unsupported requests and continues serving pings",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Return a structured correlated error for unsupported requests without reflecting their type." }]
  }
};

export function registerUnsupportedRequestCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
        const api: BridgeApi = getApi();
        const connection: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
        try {
                        const assertionValue1: unknown = JSON.parse(await connection.firstMessage);
const assertionValue2: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue1, assertionValue2);
            const replies: Promise<string[]> = new Promise(function awaitReplies(resolve: (value: string[]) => void, reject: (reason?: unknown) => void): void {
                const received: string[] = [];
                function rejectOnTimeout(): void { reject(new Error("Timed out waiting for responses.")); }
                const timeout: NodeJS.Timeout = setTimeout(rejectOnTimeout, 3_000);
                function collectReply(event: NodeWebSocket.MessageEvent): void {
                    received.push(String(event.data));
                    if (received.length === 2) {
                        clearTimeout(timeout);
                        resolve(received);
                    }
                }
                connection.socket.addEventListener("message", collectReply);
            });
            connection.socket.send(JSON.stringify({
              version: 1,
              type: "private-unknown-operation",
              id: "request-7"
            }));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "request-8" }));
            const responses: string[] = await replies;
                        const assertionValue3: unknown = JSON.parse(responses[0]);
const assertionValue4: unknown = {
  version: 1,
  type: "error",
  id: "request-7",
  code: "unsupported_request"
            };
assert.deepStrictEqual(assertionValue3, assertionValue4);
                        const assertionValue5: unknown = JSON.parse(responses[1]);
const assertionValue6: unknown = { version: 1, type: "pong", id: "request-8" };
assert.deepStrictEqual(assertionValue5, assertionValue6);
        } finally {
            await closeWebSocket(connection.socket);
        }
    });
}
