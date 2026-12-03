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
  title: "preserves HTTP behavior on the dynamically allocated port",
  testType: 'webapi',
  prompt: {
    availability: "unavailable",
    reason: "The test predates prompt provenance.",
    history: []
  }
};

export function registerDynamicPortHttpCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
            const api: BridgeApi = getApi();
            assert.notStrictEqual(api.port, fixedPort);
                        const assertionValue1: unknown = (await request(api.port, "GET")).statusCode;
assert.strictEqual(assertionValue1, 404);
                        const assertionValue2: unknown = (await request(api.port, "POST")).statusCode;
assert.strictEqual(assertionValue2, 405);
        });
}
