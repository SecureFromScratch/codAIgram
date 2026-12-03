import * as assert from "node:assert";
import * as vscode from "vscode";
import { connectWebSocket, closeWebSocket, rejectUpgrade, trustedOrigin } from "./extension.helpers";
import type { BridgeApi, ConnectedWebSocket } from "./extension.helpers";
import type { TestCaseMetadata } from "../testCaseMetadata";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "copies a new nonce after connection and rejects both used nonces",
  testType: 'webapi',
  prompt: {
    availability: "unavailable",
    reason: "Nonce rotation coverage does not require a prompt.",
    history: []
  }
};

export function registerClipboardNonceRotationCase(getApi: () => BridgeApi): void {
    test(TEST_CASE_METADATA.title, async () => {
        const api: BridgeApi = getApi();
        const firstUrl: string = await vscode.commands.executeCommand("codaigram-bridge.copyConnectionUrl") as string;
                const assertionValue1: unknown = await vscode.env.clipboard.readText();
assert.strictEqual(assertionValue1, firstUrl);
        const firstNonce: string = new URL(firstUrl).pathname.slice(1);
        const firstSession: ConnectedWebSocket = await connectWebSocket(api.port, firstNonce, trustedOrigin);
        await closeWebSocket(firstSession.socket);

        for (let attempt: number = 0; attempt < 20 && api.token === firstNonce; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 25));
        }

        const secondUrl: string = await vscode.commands.executeCommand("codaigram-bridge.copyConnectionUrl") as string;
                const assertionValue2: unknown = await vscode.env.clipboard.readText();
assert.strictEqual(assertionValue2, secondUrl);
        const secondNonce: string = new URL(secondUrl).pathname.slice(1);
        assert.notStrictEqual(secondNonce, firstNonce);
        const secondSession: ConnectedWebSocket = await connectWebSocket(api.port, secondNonce, trustedOrigin);
        await closeWebSocket(secondSession.socket);

                const assertionValue3: unknown = await rejectUpgrade(api.port, `/${secondNonce}`, `127.0.0.1:${api.port}`, trustedOrigin);
assert.strictEqual(assertionValue3, 401);
                const assertionValue4: unknown = await rejectUpgrade(api.port, `/${firstNonce}`, `127.0.0.1:${api.port}`, trustedOrigin);
assert.strictEqual(assertionValue4, 401);
    });
}
