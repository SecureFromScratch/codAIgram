import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import * as fs from "node:fs/promises";
import * as http from "node:http";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
import * as vscode from "vscode";
import NodeWebSocket from "ws";

import { fixedPort, trustedOrigin, request, rejectUpgrade, upgradeStatus, connectWebSocket, closeWebSocket, waitForFile } from "./extension.helpers";
import type { BridgeApi, ConnectedWebSocket } from "./extension.helpers";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "allows one connection after failed auth and consumes the token permanently",
  testType: 'webapi',
  prompt: {
    availability: "unavailable",
    reason: "The test predates prompt provenance.",
    history: []
  }
};

export function registerConsumeTokenAfterFailedAuthCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
            const api: BridgeApi = getApi();
                        const assertionValue1: unknown = await rejectUpgrade(api.port, "/incorrect-token");
assert.strictEqual(assertionValue1, 401);
            const connection: ConnectedWebSocket = await connectWebSocket(api.port, api.token);
            try {
                                const assertionValue2: unknown = JSON.parse(await connection.firstMessage);
const assertionValue3: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue2, assertionValue3);
                connection.socket.send("Ping");
                await Promise.resolve();
                assert.strictEqual(connection.socket.readyState, NodeWebSocket.OPEN);
                                const assertionValue4: unknown = await rejectUpgrade(api.port, `/${api.token}`);
assert.strictEqual(assertionValue4, 401);
            } finally {
                await closeWebSocket(connection.socket);
            }
                        const assertionValue5: unknown = await rejectUpgrade(api.port, `/${api.token}`);
assert.strictEqual(assertionValue5, 401);
        });
}
