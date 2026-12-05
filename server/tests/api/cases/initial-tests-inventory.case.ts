import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from "node:assert/strict";
import { loggedFetch } from "../../../dist/server_utils.js";
import type { Server } from "node:net";
import { test } from "node:test";
import { createApp } from "../../../dist/app.js";
import { MemoryClassRepository } from "../../../dist/memory-class-repository.js";
import type { TestDetails } from "../../../dist/memory-repository.js";
import type { TestSummary } from "../support/inventory-history-support.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "stores an initial tests inventory",
  testType: 'webapi',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "add an in-memory codaigram test: start with an empty in-memory db. call updateTests route with 2 mock tests info, call getTests route and check that returned tests are the same as initially pushed." },
    ],
  },
};
export function registerInitialTestsInventoryCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const server: ReturnType<ReturnType<typeof createApp>["listen"]> =
      createApp(new MemoryClassRepository()).listen(0, "127.0.0.1");
    try {
      await new Promise<void>((resolve) =>
        server.once("listening", resolve),
      );
      const address: ReturnType<Server["address"]> = server.address();
      assert.ok(address && typeof address !== "string");
      const baseUrl: string = `http://127.0.0.1:${String(address.port)}/api/mock-project`;
      const tests: TestDetails[] = [
        {
          group: "model",
          name: "parse",
          description: "parses a model",
          prompt: "Test parsing.",
        },
        {
          group: "model",
          name: "render",
          description: "renders a model",
          prompt: "Test rendering.",
        },
      ];
      const update: Response = await loggedFetch(`${baseUrl}/updateTests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(tests),
      });
      assert.equal(update.status, 200);
      const read: Response = await loggedFetch(`${baseUrl}/getTests`);
      assert.equal(read.status, 200);
      const entries: TestSummary[] = await read.json() as TestSummary[];
      const uploadedTestDescriptions: { group: string; name: string; description: string }[] = entries.map(({ group, name, description }) : { group: string; name: string; description: string; } => ({ group, name, description }));
      const storedTestDescriptions: { group: string; name: string; description: string }[] = tests.map(({ group, name, description }) : { group: string; name: string; description: string; } => ({ group, name, description }));
      assert.deepEqual(uploadedTestDescriptions, storedTestDescriptions);
      entries.forEach((entry) => { const testInventoryOmitsPrompts: boolean = !('prompt' in entry); assert.ok(testInventoryOmitsPrompts); const testInventoryTimestampIsValid: boolean = !Number.isNaN(Date.parse(entry.lastChangedAt)); assert.ok(testInventoryTimestampIsValid); });
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error?: Error) =>
          error ? reject(error) : resolve(),
        ),
      );
    }
  });
}
