import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createLocalFirestore, FirestoreClassRepository } from '../../../dist/firestore-repository.js';
import type { ClassDetails } from '../../../dist/memory-repository.js';
import type { CurrentClass } from '../../../dist/class-revision.js';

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
        component: '',
        methods: [],
        relations: [],
        isPartial: true,
      });
      const repository: FirestoreClassRepository = new FirestoreClassRepository(database, collection);
      const classesAfterInvalidLegacyData: ClassDetails[] = await repository.getClasses('mock-project');
      const expectedClassesAfterInvalidLegacyData: ClassDetails[] = [];
      assert.deepEqual(classesAfterInvalidLegacyData, expectedClassesAfterInvalidLegacyData);
      const detailsAfterInvalidLegacyData: ClassDetails[] = await repository.getDetails('mock-project', [legacyName]);
      const expectedDetailsAfterInvalidLegacyData: ClassDetails[] = [];
      assert.deepEqual(detailsAfterInvalidLegacyData, expectedDetailsAfterInvalidLegacyData);
      await database.collection(`projects/mock-project/${collection}_snapshots`).doc(snapshotName).set({
        value: {
            name: snapshotName,
            component: '',
            methods: [],
            relations: [],
            isPartial: true,
          },
        revisionCount: 1,
      });
      const invalidStoredClassSnapshotRequest: Promise<CurrentClass[]> = repository.getClassSnapshots('mock-project');
      const invalidClassSnapshotErrorPattern: RegExp = /Stored class snapshot is invalid/;
      await assert.rejects(invalidStoredClassSnapshotRequest, invalidClassSnapshotErrorPattern);
    } finally {
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_snapshots`));
      await database.terminate();
    }
  });
}
