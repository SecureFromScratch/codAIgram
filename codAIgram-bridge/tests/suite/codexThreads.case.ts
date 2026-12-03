import * as assert from "node:assert";
import { ok, type Result } from "neverthrow";
import { CodexThreadManager } from "../../src/codexThreads";
import type { CodexThreadMappingStoreContract } from "../../src/codexThreads";
import type { TestCaseMetadata } from "../testCaseMetadata";

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "associates conversations with started and resumed Codex threads",
  testType: 'internalApi',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/19 00:00", text: "Create and resume Codex threads with conversation mappings." }]
  }
};

export function registerCodexThreadsCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const stored: Map<string, string> = new Map<string, string>();
    const calls: string[] = [];
    const mappings: CodexThreadMappingStoreContract = {
      read: (conversationId) => stored.get(conversationId),
      write: (conversationId, threadId) => { stored.set(conversationId, threadId); }
    };
    const request = async (method: string): Promise<Result<unknown, string>> => {
      calls.push(method);
      return ok({ thread: { id: "thread-1" } });
    };
    const manager: CodexThreadManager = new CodexThreadManager(request, mappings);
        const assertionValue1: unknown = (await manager.start("conversation-1", "C:\\workspace"))._unsafeUnwrap();
assert.strictEqual(assertionValue1, "thread-1");
        const assertionValue2: unknown = (await manager.resume("conversation-1"))._unsafeUnwrap();
assert.strictEqual(assertionValue2, "thread-1");
        const assertionValue3: unknown = ["thread/start", "thread/resume"];
assert.deepStrictEqual(calls, assertionValue3);
        const assertionValue4: unknown = (await manager.resume("missing"))._unsafeUnwrapErr();
assert.strictEqual(assertionValue4, "missing_mapping");
  });
}
