import assert from "node:assert/strict";
import type { Server } from "node:net";
import { test } from "node:test";
import { createApp } from "../../../dist/app.js";
import { MemoryClassRepository } from "../../../dist/memory-class-repository.js";
import { loggedFetch } from "../../../dist/server_utils.js";
import type { TestCaseMetadata } from "../../test-case-metadata.js";

interface ScannerSourceFile {
  workspaceFolder: string;
  path: string;
}

interface ScannerTestMetadata {
  group: string;
  name: string;
  description: string;
  prompt: string;
  testType: 'playwright';
  sourceFile: ScannerSourceFile;
  modifiedAt: string;
}

interface TestInventoryEntry {
  group: string;
  name: string;
  testType?: string;
  sourceFile?: ScannerSourceFile;
  modifiedAt?: string;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "returns a test source file and its last scanner-recorded modification time",
  testType: 'webapi',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/29 00:00", text: "Add an API test proving getTests returns the test definition file and the file modification time recorded by the latest scanner metadata update." },
    ],
  },
};

export function registerTestSourceMetadataCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const server: ReturnType<ReturnType<typeof createApp>["listen"]> =
      createApp(new MemoryClassRepository()).listen(0, "127.0.0.1");
    try {
      await new Promise<void>((resolve) => server.once("listening", resolve));
      const address: ReturnType<Server["address"]> = server.address();
            const assertionValue1: unknown = address && typeof address !== "string";
assert.ok(assertionValue1);
      const baseUrl: string = `http://127.0.0.1:${String(address.port)}/api/mock-project`;
      const scannerMetadata: ScannerTestMetadata = {
        group: "model",
        name: "parse",
        description: "parses a model",
        prompt: "Verify source metadata.",
        testType: 'playwright',
        sourceFile: {
          workspaceFolder: "mock-project",
          path: "tests/model/parse.case.ts",
        },
        modifiedAt: "2026-11-28T18:42:17.000Z",
      };

      const update: Response = await loggedFetch(`${baseUrl}/updateTests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify([scannerMetadata]),
      });
      assert.equal(update.status, 200);

      const read: Response = await loggedFetch(`${baseUrl}/getTests`);
      assert.equal(read.status, 200);
      const entries: TestInventoryEntry[] = await read.json() as TestInventoryEntry[];
      const entry: TestInventoryEntry | undefined = entries.find((item: TestInventoryEntry): boolean => item.group === scannerMetadata.group && item.name === scannerMetadata.name);

      assert.ok(entry, "getTests should include the scanned test");
      assert.equal(entry.testType, scannerMetadata.testType);
      assert.deepEqual(entry.sourceFile, scannerMetadata.sourceFile);
      assert.equal(entry.modifiedAt, scannerMetadata.modifiedAt);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error?: Error) => error ? reject(error) : resolve()),
      );
    }
  });
}
