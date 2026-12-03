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
  title: "rejects invalid Host headers without consuming the token",
  testType: 'webapi',
  prompt: {
    availability: "unavailable",
    reason: "The test predates prompt provenance.",
    history: []
  }
};

export function registerRejectInvalidHostCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
            const api: BridgeApi = getApi();
            const token: string = api.token;
                        const assertionValue1: unknown = await rejectUpgrade(api.port, `/${token}`, "");
assert.strictEqual(assertionValue1, 401);
                        const assertionValue2: unknown = await rejectUpgrade(api.port, `/${token}`, `localhost:${api.port + 1}`);
assert.strictEqual(assertionValue2, 401);
                        const assertionValue3: unknown = await rejectUpgrade(api.port, `/${token}`, `attacker.example:${api.port}`);
assert.strictEqual(assertionValue3, 401);
                        const assertionValue4: unknown = await rejectUpgrade(api.port, `/${token}`, `127.0.0.1.evil.example:${api.port}`);
assert.strictEqual(assertionValue4, 401);
            const connection: ConnectedWebSocket = await connectWebSocket(api.port, token);
            try {
                                const assertionValue5: unknown = JSON.parse(await connection.firstMessage);
const assertionValue6: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue5, assertionValue6);
            } finally {
                await closeWebSocket(connection.socket);
            }
        });
}
