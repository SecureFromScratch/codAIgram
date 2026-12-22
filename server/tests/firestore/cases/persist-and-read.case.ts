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
import type { ClassDetailsT } from "../../../dist/memory-repository.js";
import type { ClassUpdate } from "../../../dist/class-revision.js";
import { classDetailsToUpdate, INITIAL_CLASS_DETAILS_FIXTURES } from "../firestore_case_support.js";
import { onlyForTests } from '@codaigram/shared/class-types';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "persists a batch which the details route reads",
  testType: 'internalApi',
  prompt: {
    availability: "unavailable",
    reason: "Migrated existing Firestore integration coverage.",
  
    history: [],
  },
};
export function registerPersistAndReadCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const database: FirebaseFirestore.Firestore = createLocalFirestore();
    const collection: string = `codaigram_test_${randomUUID().replaceAll("-", "")}`;
    const added: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
      name: "IntegrationAdded",
      component: '',
      methods: [{ 
        name: "save", 
        overloads: [{ args: [{ arg: "value", t: "string" }] }]
      }],
      relations: [],
      
    });
    try {
      const repository: FirestoreClassRepository = new FirestoreClassRepository(database, collection);
      const initialUpdates: ClassUpdate[] = INITIAL_CLASS_DETAILS_FIXTURES.map(classDetailsToUpdate);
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
         assert.ok(address && typeof address !== "string");
        const base: string = `http://127.0.0.1:${String(address.port)}/api/mock-project`;
        const changed: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
          name: "Class",
          component: '',
          methods: [{ name: "inspect", overloads: [{ args: [] }] }],
          relations: [],
          
        });
        const apiClasses: ClassUpdate[] = [added, changed].map(classDetailsToUpdate);
        const update: Response = await loggedFetch(`${base}/updateClasses`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            origin: { kind: 'user', name: 'firestore-test', version: 'v1' },
            classes: apiClasses,
          }),
        });
        assert.equal(update.status, 200);
        const read: Response = await loggedFetch(`${base}/classesDetails`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ classNames: [added.name, changed.name] }),
        });
         const persistedClassDetails: unknown = await read.json();
         const expectedPersistedClassDetails: ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([added, changed]);
         assert.deepEqual(persistedClassDetails, expectedPersistedClassDetails);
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
