import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createLocalFirestore, FirestoreClassRepository } from '../../../dist/firestore-repository.js';
import type { ClassOrigin } from '../../../dist/class-revision.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'does not create revisions from unversioned flat class documents',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/01 11:20', text: 'in firestore repository - I think we can remove the legacy storage types and related code.' },
    ],
  },
};

export function registerClassUnversionedStorageCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const database: FirebaseFirestore.Firestore = createLocalFirestore();
    const collection: string = `unversioned_${randomUUID().replaceAll('-', '')}`;
    const origin: ClassOrigin = { kind: 'user', name: 'yariv', version: 'v1' };
    try {
      await database.collection(`projects/mock-project/${collection}`).doc('OldClass').set({
        name: 'OldClass',
        methods: [{
          name: 'find',
          overloads: [{ args: [{ arg: 'name', t: 'string' }] }]
        }],
        relations: [],
        nonCryptoGuid: '123e4567-e89b-42d3-a456-426614174000',
      });
      const repository: FirestoreClassRepository = new FirestoreClassRepository(database, collection);
      assert.deepEqual(await repository.getClasses('mock-project'), []);
      await assert.rejects(repository.updateClassSnapshots('mock-project', [{
        name: 'Renamed',
        renameOf: 'OldClass',
        methods: [],
        relations: [],
      }], origin));
      await assert.rejects(repository.updateClassSnapshots('mock-project', [{
        name: 'OldClass',
        state: 'deleted',
        methods: [],
        relations: [],
      }], origin));
      assert.deepEqual(await repository.getClassHistory('mock-project', ['Renamed', 'OldClass']), []);
    } finally {
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_snapshots`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_metadata`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_revision_ids`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_class_guids`));
      await database.terminate();
    }
  });
}
