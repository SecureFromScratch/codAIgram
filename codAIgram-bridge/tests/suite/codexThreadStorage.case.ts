import * as assert from "node:assert";
import { createCodexThreadMappingStore } from "../../src/codexThreadStorage";
import type { CodexThreadMappingStoreContract } from "../../src/codexThreads";
import type * as vscode from "vscode";
import type { TestCaseMetadata } from "../testCaseMetadata";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "persists Codex thread mappings in extension state",
  testType: 'internalApi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/19 00:00", text: "Persist conversation-to-thread mappings across extension activation." }]
  }
};

export function registerCodexThreadStorageCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const createdInstance: Map<string, unknown> = new Map<string, unknown>();
    const get: <T>(key: string, fallback?: T) => T | undefined = ((key: string, fallback: unknown) => createdInstance.has(key) ? createdInstance.get(key) : fallback) as <T>(key: string, fallback?: T) => T | undefined;
    const update = async (key: string, value: unknown): Promise<void> => { createdInstance.set(key, value); };
    const state: vscode.Memento = { get, update, keys: () => [...createdInstance.keys()] };
    const store: CodexThreadMappingStoreContract = createCodexThreadMappingStore(state);
    const missing: string | undefined = createdInstance.get("missing") as string | undefined;
    const readResult: unknown = store.read("conversation");
    assert.strictEqual(readResult, missing);
    store.write("conversation", "thread");
    const conversationReadResult: unknown = store.read("conversation");
    assert.strictEqual(conversationReadResult, "thread");
  });
}
