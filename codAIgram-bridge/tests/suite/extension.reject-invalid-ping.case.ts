import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import type { BridgeApi, ConnectedWebSocket } from "./extension.helpers";
import { closeWebSocket, connectWebSocket, receiveMessages } from "./extension.helpers";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "ignores malformed and invalid ping messages without closing the connection",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Validate the entire inbound ping shape and safely ignore invalid messages." }]
  }
};

export function registerRejectInvalidPingCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
        const api: BridgeApi = getApi();
        const connection: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
        try {
                        const assertionValue1: unknown = JSON.parse(await connection.firstMessage);
const assertionValue2: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue1, assertionValue2);
            const response: Promise<string[]> = receiveMessages(connection.socket, 1, 3_000);
            connection.socket.send("not json");
            connection.socket.send("null");
            connection.socket.send("[]");
            connection.socket.send(JSON.stringify({ version: 2, type: "ping", id: "bad" }));
            connection.socket.send(JSON.stringify({ version: 1, type: "", id: "bad" }));
            connection.socket.send(JSON.stringify({ version: 1, type: 7, id: "bad" }));
            connection.socket.send(JSON.stringify({ version: 1, id: "bad" }));
            connection.socket.send(JSON.stringify({ version: 1, type: "x".repeat(129), id: "bad" }));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping" }));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: 1 }));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "" }));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "x".repeat(4097) }));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "bad", extra: true }));
            connection.socket.send(Buffer.from('{"version":1,"type":"ping","id":"binary"}'));
            connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "valid" }));
                        const assertionValue3: unknown = JSON.parse((await response)[0]!);
const assertionValue4: unknown = { version: 1, type: "pong", id: "valid" };
assert.deepStrictEqual(assertionValue3, assertionValue4);
        } finally {
            await closeWebSocket(connection.socket);
        }
    });
}
