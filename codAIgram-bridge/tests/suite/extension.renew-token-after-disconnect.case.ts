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
  title: "generates a fresh token after disconnect and accepts a new session",
  testType: 'webapi',
  prompt: {
    availability: "unavailable",
    reason: "The test predates prompt provenance.",
    history: []
  }
};

export function registerRenewTokenAfterDisconnectCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
            const api: BridgeApi = getApi();
            await vscode.commands.executeCommand("codaigram-bridge.regenerateToken");
            const disconnectedToken: string = api.token;
            const firstSession: ConnectedWebSocket = await connectWebSocket(api.port, disconnectedToken);
                        const assertionValue1: unknown = JSON.parse(await firstSession.firstMessage);
const assertionValue2: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue1, assertionValue2);
            await closeWebSocket(firstSession.socket);

            for (let attempt: number = 0; attempt < 20 && api.token === disconnectedToken; attempt += 1) {
                await new Promise((resolve) => setTimeout(resolve, 25));
            }
            const renewedToken: string = api.token;
            assert.notStrictEqual(renewedToken, disconnectedToken);
                        const assertionValue3: unknown = await rejectUpgrade(api.port, `/${disconnectedToken}`);
assert.strictEqual(assertionValue3, 401);

            const secondSession: ConnectedWebSocket = await connectWebSocket(api.port, renewedToken);
            try {
                                const assertionValue4: unknown = JSON.parse(await secondSession.firstMessage);
const assertionValue5: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue4, assertionValue5);
            } finally {
                await closeWebSocket(secondSession.socket);
            }
        });
}
