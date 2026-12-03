import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import type { RawData } from "ws";
import type { BridgeApi, ConnectedWebSocket } from "./extension.helpers";
import { closeWebSocket, connectWebSocket } from "./extension.helpers";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "closes on duplicate pending IDs without ambiguous responses",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Close on a duplicate pending request ID without sending an ambiguous error." }]
  }
};

function nextMessage(connection: ConnectedWebSocket): Promise<string> {
    return new Promise((resolve) => connection.socket.once("message", (data: RawData) => resolve(data.toString())));
}

function closedWithoutMessages(connection: ConnectedWebSocket): Promise<number> {
    function rejectOnTimeout(reject: (reason?: unknown) => void): void {
        reject(new Error("Expected duplicate ID to close the connection."));
    }
    return new Promise(function awaitClose(resolve: (value: number) => void, reject: (reason?: unknown) => void): void {
        const timeout: NodeJS.Timeout = setTimeout(rejectOnTimeout.bind(reject, reject), 2_000);
        const messages: string[] = [];
        function collectMessage(data: RawData): void { messages.push(data.toString()); }
        function resolveClose(code: number): void {
            clearTimeout(timeout);
            if (messages.length > 0) {
                reject(new Error("Unexpected response before duplicate ID close."));
            } else {
                resolve(code);
            }
        }
        connection.socket.on("message", collectMessage);
        connection.socket.once("close", resolveClose);
    });
}

export function registerDuplicateRequestIdCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
        const api: BridgeApi = getApi();
        const types: string[] = ["ping", "cancel"];
        for (let index: number = 0; index < types.length; index += 1) {
            const type: string = types[index];
            const oldToken: string = api.token;
            const connection: ConnectedWebSocket = await connectWebSocket(api.port, oldToken);
            try {
                                const assertionValue1: unknown = JSON.parse(await connection.firstMessage);
const assertionValue2: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue1, assertionValue2);
                const barrier: Promise<string> = nextMessage(connection);
                connection.socket.send(JSON.stringify({
                  version: 1,
                  type: "wait_for_active_editor_change",
                  id: "duplicate"
                }));
                connection.socket.send(JSON.stringify({ version: 1, type: "ping", id: "barrier" }));
                                const assertionValue3: unknown = JSON.parse(await barrier);
const assertionValue4: unknown = { version: 1, type: "pong", id: "barrier" };
assert.deepStrictEqual(assertionValue3, assertionValue4);
                const closed: Promise<number> = closedWithoutMessages(connection);
                if (type === "cancel") {
                    connection.socket.send(JSON.stringify({ version: 1, type, id: "duplicate", targetId: "duplicate" }));
                } else {
                    connection.socket.send(JSON.stringify({ version: 1, type, id: "duplicate" }));
                }
                                const assertionValue5: unknown = await closed;
assert.strictEqual(assertionValue5, 1008);
            } finally {
                await closeWebSocket(connection.socket);
            }
            for (let attempt: number = 0; attempt < 40 && api.token === oldToken; attempt += 1) {
                await new Promise((resolve) => setTimeout(resolve, 25));
            }
            assert.notStrictEqual(api.token, oldToken);
        }
        const next: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
        try {
                        const assertionValue6: unknown = JSON.parse(await next.firstMessage);
const assertionValue7: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue6, assertionValue7);
            const response: Promise<string> = nextMessage(next);
            next.socket.send(JSON.stringify({
              version: 1,
              type: "cancel",
              id: "check",
              targetId: "duplicate"
            }));
                        const assertionValue8: unknown = JSON.parse(await response);
const assertionValue9: unknown = {
  version: 1,
  type: "error",
  id: "check",
  code: "request_not_pending"
            };
assert.deepStrictEqual(assertionValue8, assertionValue9);
        } finally {
            await closeWebSocket(next.socket);
        }
    });
}

