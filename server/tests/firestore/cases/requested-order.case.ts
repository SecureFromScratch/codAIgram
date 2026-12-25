import { requireListeningPort } from '../../server-address.js';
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
import { classDetailsToUpdate, INITIAL_CLASS_DETAILS_FIXTURES } from "../firestore_case_support.js";
import type { ClassUpdate } from "../../../dist/class-revision.js";
import { classDetailsArrayFromJson } from '../../api/support/class-history-support.js';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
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
      const initialUpdates: ClassUpdate[] = INITIAL_CLASS_DETAILS_FIXTURES.map(classDetailsToUpdate);
      await repository.updateClassSnapshots("mock-project", initialUpdates, {
        kind: 'scan',
        name: 'firestore-test',
        version: 'initial-v1',
      });
      const server: Server =
        createApp(repository).listen(
          0,
          "127.0.0.1",
        );
      try {
        await new Promise<void>((resolve) =>
          server.once("listening", resolve),
        );
        const port: number = requireListeningPort(server);
        const response: Response = await loggedFetch(
          `http://127.0.0.1:${String(port)}/api/mock-project/classesDetails`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              classNames: ["Class", "Missing", "ClassDiagram", "Class"],
            }),
          },
        );
        assert.equal(response.status, 200);
        const result: ClassDetailsT[] = classDetailsArrayFromJson(await response.json());
         const returnedClassNames: string[] = result.map((item) : string => item.name.exposeUnchecked());
         const expectedRequestedClassNames: string[] = ["Class", "ClassDiagram", "Class"];
        assert.deepEqual(
           returnedClassNames,
           expectedRequestedClassNames,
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
