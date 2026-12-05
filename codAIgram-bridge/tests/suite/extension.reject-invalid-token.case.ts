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
  title: "rejects missing and invalid tokens with 401",
  testType: 'webapi',
  prompt: {
    availability: "unavailable",
    reason: "The test predates prompt provenance.",
    history: []
  }
};

export function registerRejectInvalidTokenCase(getApi: () => BridgeApi): void {
  test(TEST_CASE_METADATA.title, async () => {
    const api: BridgeApi = getApi();
    const RejectUpgrade: unknown = await rejectUpgrade(api.port, "/");
    assert.strictEqual(RejectUpgrade, 401);
    const incorrectTokenRejectionStatus: unknown = await rejectUpgrade(api.port, "/incorrect-token");
    assert.strictEqual(incorrectTokenRejectionStatus, 401);
  });
}
