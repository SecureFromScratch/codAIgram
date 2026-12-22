import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createLocalFirestore, FirestoreClassRepository } from '../../../dist/firestore-repository.js';
import type { ClassOrigin, ClassUpdate } from '../../../dist/class-revision.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'retains both revision deltas when class updates overlap',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/15 09:35', text: 'calling updateClasses is with a SINGLE originatoor type, name, version tag (usually a timestamp). all changes in that updated are attributed to them - including the deletion. in fact - a good storage structure will hold the current state in one document type and the history in another, where history only has the originators name etc once.' },
    ],
  },
};

export function registerClassHistoryConcurrencyCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const database: FirebaseFirestore.Firestore = createLocalFirestore();
    const collection: string = `codaigram_concurrency_test_${randomUUID().replaceAll('-', '')}`;
    const base: ClassOrigin = { kind: 'scan', name: 'scanner', version: 'v1' };
    const alice: ClassOrigin = { kind: 'user', name: 'alice', version: 'v2' };
    const bob: ClassOrigin = { kind: 'user', name: 'bob', version: 'v3' };
    try {
      const repository: FirestoreClassRepository = new FirestoreClassRepository(database, collection);
      await repository.updateClassSnapshots("mock-project", [classSnapshot('initial')], base);
      await Promise.all([
        repository.updateClassSnapshots("mock-project", [classSnapshot('aliceEdit')], alice),
        repository.updateClassSnapshots("mock-project", [classSnapshot('bobEdit')], bob),
      ]);
      const reference: FirebaseFirestore.DocumentReference = database.collection(`projects/mock-project/${collection}_snapshots`).doc('Notebook');
      const revisions: FirebaseFirestore.QuerySnapshot = await reference.collection('revisions').orderBy('ordinal').get();
      assert.equal(revisions.size, 3);
      const recordedRevisionOriginNames: Set<string> = new Set(revisions.docs.map((item) : string => item.data().value.origin.name));
      const expectedRevisionOriginNames: Set<string> = new Set(['scanner', 'alice', 'bob']);
      assert.deepEqual(recordedRevisionOriginNames, expectedRevisionOriginNames);
      const history: Awaited<ReturnType<FirestoreClassRepository['getClassHistory']>> = await repository.getClassHistory("mock-project", ['Notebook']);
      const aliceMethodChangeIsInHistory: boolean | undefined = history[0]?.methods.some((item) : unknown => item.name === 'aliceEdit');
      assert.ok(aliceMethodChangeIsInHistory);
      const bobMethodChangeIsInHistory: boolean | undefined = history[0]?.methods.some((item) : unknown => item.name === 'bobEdit');
      assert.ok(bobMethodChangeIsInHistory);
      const activeMethodHistoryCount: number | undefined = history[0]?.methods.filter((item) : unknown => item.status === 'active').length;
      assert.equal(activeMethodHistoryCount, 1);
    } finally {
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_snapshots`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_metadata`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_revision_ids`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_class_guids`));
      await database.terminate();
    }
  });
}

function classSnapshot(name: string): ClassUpdate {
  return {
    name: 'Notebook',
    component: '',
    methods: [{ name, overloads: [{ args: [] }] }],
    relations: [],
  };
}
