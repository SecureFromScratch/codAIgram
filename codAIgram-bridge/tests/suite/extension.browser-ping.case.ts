import type { TestCaseMetadata } from "../testCaseMetadata";
import * as assert from "node:assert";
import { chromium } from "playwright-core";
import type { Browser, Page } from "playwright-core";
import type { BridgeApi } from "./extension.helpers";

interface SessionEnvelope {
    readonly version: number;
    readonly type: string;
    readonly sessionId: string;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "responds to browser pings with correlated pongs",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/18 00:00", text: "Add a version 1 ping request and correlated pong response with a client-supplied identifier." }]
  }
};

export function registerBrowserPingCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
        const api: BridgeApi = getApi();
        const browserPath: string | undefined = process.env.CODAIGRAM_BRIDGE_CHROMIUM_PATH;
        const httpUrl: string | undefined = process.env.CODAIGRAM_BRIDGE_HTTP_URL;
        assert.ok(browserPath);
        assert.ok(httpUrl);
        const browser: Browser = await chromium.launch({ executablePath: browserPath, headless: true });
        try {
            const page: Page = await browser.newPage();
            await page.goto(httpUrl);
            const messages: unknown[] = await page.evaluate(runBrowserPing, { port: api.port, token: api.token });
                        const assertionValue1: unknown = messages.map((message: unknown): unknown => JSON.parse(String(message)));
const assertionValue2: unknown = [
                { version: 1, type: "welcome" },
                assertSessionMessage(messages[1]),
                { version: 1, type: "pong", id: "first" },
                { version: 1, type: "pong", id: "second" }
            ];
assert.deepStrictEqual(assertionValue1, assertionValue2);
        } finally {
            await browser.close();
        }
    });
}

async function runBrowserPing(input: { port: number; token: string }): Promise<string[]> {
    const socket: WebSocket = new WebSocket(`ws://localhost:${input.port}/${input.token}`);
    return new Promise<string[]>(function receiveBrowserPing(resolve, reject) {
        const timeout: NodeJS.Timeout = setTimeout(function rejectPingTimeout() {
            socket.close();
            reject(new Error("Timed out waiting for correlated pongs."));
        }, 3_000);
        const received: string[] = [];
        socket.addEventListener("message", function handlePingMessage(event) {
            received.push(String(event.data));
            if (received.length === 2) {
                socket.send(JSON.stringify({ version: 1, type: "ping", id: "first" }));
                socket.send(JSON.stringify({ version: 1, type: "ping", id: "second" }));
            } else if (received.length === 4) {
                clearTimeout(timeout);
                socket.close();
                resolve(received);
            }
        });
        socket.addEventListener("error", function rejectPingError() {
            clearTimeout(timeout);
            reject(new Error("Browser WebSocket failed."));
        }, { once: true });
    });
}

function assertSessionMessage(message: unknown): unknown {
    const parsed: SessionEnvelope = JSON.parse(String(message)) as SessionEnvelope;
        const assertionValue3: unknown = Object.keys(parsed).sort();
const assertionValue4: unknown = ["sessionId", "type", "version"];
assert.deepStrictEqual(assertionValue3, assertionValue4);
    assert.strictEqual(parsed.version, 1);
    assert.strictEqual(parsed.type, "session");
        const assertionValue5: unknown = typeof parsed.sessionId;
assert.strictEqual(assertionValue5, "string");
    assert.ok(parsed.sessionId);
    return parsed;
}
