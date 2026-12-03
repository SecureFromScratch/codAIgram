import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from "node:assert/strict";
import { loggedFetch } from "../../../dist/server_utils.js";
import type { Server } from "node:net";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createApp } from "../../../dist/app.js";
import {
  createLocalFirestore,
  FirestoreClassRepository,
} from "../../../dist/firestore-repository.js";
import { INITIAL_CLASSES } from "../../../dist/memory-class-repository.js";
import { classDetailsToUpdate } from "../firestore_case_support.js";
import type { ClassUpdate } from "../../../dist/class-revision.js";
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "preserves requested order and duplicates",
  testType: 'internalApi',
  prompt: {
    availability: "unavailable",
    reason: "Migrated existing Firestore integration coverage.",
  
    history: [],
  },
};
export function registerRequestedOrderCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const database: FirebaseFirestore.Firestore = createLocalFirestore();
    const collection: string = `codaigram_test_${randomUUID().replaceAll("-", "")}`;
    try {
      const repository: FirestoreClassRepository = new FirestoreClassRepository(database, collection);
      const initialUpdates: ClassUpdate[] = INITIAL_CLASSES.map(classDetailsToUpdate);
      await repository.updateClassSnapshots("mock-project", initialUpdates, {
        kind: 'scan',
        name: 'firestore-test',
        version: 'initial-v1',
      });
      const server: ReturnType<ReturnType<typeof createApp>["listen"]> =
        createApp(repository).listen(
          0,
          "127.0.0.1",
        );
      try {
        await new Promise<void>((resolve) =>
          server.once("listening", resolve),
        );
        const address: ReturnType<Server["address"]> = server.address();
                const assertionValue1: unknown = address && typeof address !== "string";
assert.ok(assertionValue1);
        const response: Response = await loggedFetch(
          `http://127.0.0.1:${String(address.port)}/api/mock-project/classesDetails`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              classNames: ["Class", "Missing", "ClassDiagram", "Class"],
            }),
          },
        );
        const result: readonly { readonly name: string; }[] = (await response.json()) as readonly { readonly name: string; }[];
                const assertionValue2: unknown = result.map((item) : string => item.name);
const assertionValue3: unknown = ["Class", "ClassDiagram", "Class"];
assert.deepEqual(
          assertionValue2,
          assertionValue3,
        );
      } finally {
        await new Promise<void>((resolve, reject) =>
          server.close((error?: Error) =>
            error ? reject(error) : resolve(),
          ),
        );
      }
    } finally {
      await database.terminate();
    }
  });
}
