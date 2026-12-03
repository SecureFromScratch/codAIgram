import type { TestCaseMetadata } from "../testCaseMetadata";
import type { Browser, Page, CDPSession } from "playwright-core";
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
  title: "rejects browser-local DNS rebinding and preserves the token",
  testType: 'playwright',
  prompt: {
    availability: "unavailable",
    reason: "The test predates prompt provenance.",
    history: []
  }
};

export function registerRejectDnsRebindingCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
            const api: BridgeApi = getApi();
            const browserPath: string | undefined = process.env.CODAIGRAM_BRIDGE_CHROMIUM_PATH;
            const httpUrl: string | undefined = process.env.CODAIGRAM_BRIDGE_HTTP_URL;
            assert.ok(browserPath, "A Chromium browser path must be provided for the HTTPS browser test.");
            assert.ok(httpUrl, "The HTTP fixture URL must be provided for the DNS rebinding test.");

            const browser: Browser = await chromium.launch({
              executablePath: browserPath,
              headless: true,
              args: ["--no-proxy-server", "--host-resolver-rules=MAP codaigram-rebind.test 127.0.0.1"]
            });
            try {
                const page: Page = await browser.newPage();
                const cdp: CDPSession = await page.context().newCDPSession(page);
                await cdp.send("Network.enable");
                let suppliedHost: string | undefined;
                cdp.on("Network.webSocketWillSendHandshakeRequest", (event) => {
                    suppliedHost = event.request.headers.Host as string | undefined;
                });
                await page.goto(httpUrl);
                const rebindRejected: boolean = await page.evaluate(runDnsRebindingProbe, { port: api.port, token: api.token });
                assert.strictEqual(rebindRejected, true, "The fictitious hostname resolving to loopback must be rejected.");
                                const assertionValue1: unknown = `codaigram-rebind.test:${api.port}`;
assert.strictEqual(suppliedHost, assertionValue1, "Chromium must send the fictitious URL hostname in its Host header.");

                const message: string = await page.evaluate(runAuthenticatedLocalWebSocketProbe, { port: api.port, token: api.token });
                                const assertionValue2: unknown = JSON.parse(message);
const assertionValue3: unknown = { version: 1, type: "welcome" };
assert.deepStrictEqual(assertionValue2, assertionValue3);
            } finally {
                await browser.close();
            }
        });
}

async function runDnsRebindingProbe(input: { port: number; token: string }): Promise<boolean> {
    const socket: WebSocket = new WebSocket(`ws://codaigram-rebind.test:${input.port}/${input.token}`);
    return new Promise<boolean>(function awaitDnsRebindingResult(resolve) {
        const timeout: NodeJS.Timeout = setTimeout(function resolveDnsTimeout() {
            socket.close();
            resolve(false);
        }, 5_000);
        socket.addEventListener("open", function resolveDnsOpen() {
            clearTimeout(timeout);
            socket.close();
            resolve(false);
        }, { once: true });
        socket.addEventListener("error", function resolveDnsError() {
            clearTimeout(timeout);
            resolve(true);
        }, { once: true });
    });
}

async function runAuthenticatedLocalWebSocketProbe(input: { port: number; token: string }): Promise<string> {
    const socket: WebSocket = new WebSocket(`ws://localhost:${input.port}/${input.token}`);
    return new Promise<string>(function awaitAuthenticatedLocalSocket(resolve, reject) {
        const timeout: NodeJS.Timeout = setTimeout(function rejectLocalSocketTimeout() {
            socket.close();
            reject(new Error("Timed out waiting for the authenticated localhost WebSocket."));
        }, 5_000);
        socket.addEventListener("message", function resolveLocalSocketMessage(event) {
            clearTimeout(timeout);
            resolve(String(event.data));
            socket.close();
        }, { once: true });
        socket.addEventListener("error", function rejectLocalSocketError() {
            clearTimeout(timeout);
            reject(new Error("The valid localhost WebSocket was rejected after the DNS rebinding attempt."));
        }, { once: true });
    });
}
