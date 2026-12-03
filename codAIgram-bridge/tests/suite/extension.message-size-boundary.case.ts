import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import type { BridgeApi, ConnectedWebSocket } from "./extension.helpers";
import { closeWebSocket, connectWebSocket, receiveMessages } from "./extension.helpers";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "accepts an exactly 65536-byte UTF-8 request",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Enforce a 64 KiB inbound message limit and verify the exact byte boundary." }]
  }
};

export function registerMessageSizeBoundaryCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
        const api: BridgeApi = getApi();
        const connection: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
        try {
                        const assertionValue1: unknown = JSON.parse(await connection.firstMessage);
const assertionValue2: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue1, assertionValue2);
            const request: string = JSON.stringify({ version: 1, type: "ping", id: "Ã©" });
            const payload: string = request + " ".repeat(65_536 - Buffer.byteLength(request, "utf8"));
                        const assertionValue3: unknown = Buffer.byteLength(payload, "utf8");
assert.strictEqual(assertionValue3, 65_536);
            const response: Promise<string[]> = receiveMessages(connection.socket, 1, 3_000);
            connection.socket.send(payload);
                        const assertionValue4: unknown = JSON.parse((await response)[0]!);
const assertionValue5: unknown = { version: 1, type: "pong", id: "Ã©" };
assert.deepStrictEqual(assertionValue4, assertionValue5);
        } finally {
            await closeWebSocket(connection.socket);
        }
    });
}
