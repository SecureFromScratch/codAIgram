import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createLocalFirestore, FirestoreClassRepository } from '../../../dist/firestore-repository.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'ignores flat legacy class documents and rejects legacy fields in snapshots',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/01 11:20', text: 'in firestore repository - I think we can remove the legacy storage types and related code.' },
    ],
  },
};

export function registerClassStorageRejectsRemovedShapeCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const database: FirebaseFirestore.Firestore = createLocalFirestore();
    const collection: string = `removed_shape_${randomUUID().replaceAll('-', '')}`;
    const legacyName: string = `Legacy_${collection}`;
    const snapshotName: string = `Snapshot_${collection}`;
    try {
      await database.collection(`projects/mock-project/${collection}`).doc(legacyName).set({
        name: legacyName,
        methods: [],
        relations: [],
        isPartial: true,
      });
      const repository: FirestoreClassRepository = new FirestoreClassRepository(database, collection);
            const assertionValue1: unknown = await repository.getClasses('mock-project');
const assertionValue2: unknown = [];
assert.deepEqual(assertionValue1, assertionValue2);
            const assertionValue3: unknown = await repository.getDetails('mock-project', [legacyName]);
const assertionValue4: unknown = [];
assert.deepEqual(assertionValue3, assertionValue4);
      await database.collection(`projects/mock-project/${collection}_snapshots`).doc(snapshotName).set({
        value: {
          name: snapshotName,
          methods: [],
          relations: [],
          isPartial: true,
        },
        revisionCount: 1,
      });
            const assertionValue5: unknown = repository.getClassSnapshots('mock-project');
const assertionValue6: unknown = /Stored class snapshot is invalid/;
await assert.rejects(assertionValue5, assertionValue6);
    } finally {
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_snapshots`));
      await database.terminate();
    }
  });
}
