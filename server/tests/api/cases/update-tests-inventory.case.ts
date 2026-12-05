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
  title: "updates and adds tests inventory records",
  testType: 'webapi',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "another server tests is calling updateTests with 1 new (mock test info and 1 updated test info. perform getTests and check we get 3 correct tests info." },
    ],
  },
};
export function registerUpdateTestsInventoryCase(): void {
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
      const original: TestDetails[] = [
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
      const update: TestDetails[] = [
        {
          group: "model",
          name: "parse",
          description: "parses an updated model",
          prompt: "Test updated parsing.",
        },
        {
          group: "api",
          name: "upload",
          description: "uploads inventory",
          prompt: "Test inventory upload.",
        },
      ];
      await loggedFetch(`${baseUrl}/updateTests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(original),
      });
      const response: Response = await loggedFetch(`${baseUrl}/updateTests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(update),
      });
      assert.equal(response.status, 200);
      const read: Response = await loggedFetch(`${baseUrl}/getTests`);
      const entries: TestSummary[] = await read.json() as TestSummary[];
      const persistedTestDescriptions: { group: string; name: string; description: string }[] = entries.map(({ group, name, description }) : { group: string; name: string; description: string; } => ({ group, name, description }));
      const expectedTestDescriptions: { group: string; name: string; description: string }[] = [update[0]!, original[1]!, update[1]!].map(({ group, name, description }) : { group: string; name: string; description: string; } => ({ group, name, description }));
      assert.deepEqual(persistedTestDescriptions, expectedTestDescriptions);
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
