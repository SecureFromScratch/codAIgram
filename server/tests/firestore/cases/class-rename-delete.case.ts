import type { TestCaseMetadata } from "../../test-case-metadata.js";
import type { ClassHistory } from "../../../dist/class-revision.js";
import type { DatabaseClassChange } from "../../../dist/memory-repository.js";
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createLocalFirestore, FirestoreClassRepository } from '../../../dist/firestore-repository.js';
import { createApp } from '../../../dist/app.js';
import { loggedFetch } from '../../../dist/server_utils.js';
import type { ClassOrigin, ClassUpdate } from '../../../dist/class-revision.js';
import type { Server } from 'node:net';
import type { ClassResponse } from '../../api/support/class-history-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


type ServerAddressT = ReturnType<Server["address"]>;

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'preserves class identity and history through Firestore renames and deletion',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/16 12:45', text: 'implement rename/deletion functionality in server' },
      { when: '2026/11/16 10:45', text: 'updateClasses should support that a class update is a rename by having an optional field renameOf: <old class name>. this should enable tracing that class historically when going from present time backwards. for deletions - rename the isPartial field to an optional "state". it can be "partial", "deleted" or missing.' },
    ],
  },
};

export function registerClassRenameDeleteCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const database: FirebaseFirestore.Firestore = createLocalFirestore();
    const collection: string = `rename_test_${randomUUID().replaceAll('-', '')}`;
    const origin: ClassOrigin = { kind: 'scan', name: 'scanner', version: 'v1' };
    const first: ClassUpdate = {
      name: 'Original',
      component: '',
      state: 'partial',
      methods: [{
        name: 'find',
        overloads: [{ args: [{ arg: 'name', t: 'string' }] }]
        }],
      relations: [],
    };
    try {
      const repository: FirestoreClassRepository = new FirestoreClassRepository(database, collection);
      await repository.updateClassSnapshots("mock-project", [first], origin);
      const id: string | undefined = (await repository.getClassSnapshots("mock-project"))[0]?.nonCryptoGuid;
      assert.ok(id);
      await repository.updateClassSnapshots("mock-project", [{
        name: 'Renamed',
        component: '',
        renameOf: 'Original',
        methods: first.methods,
        relations: [],
      }], { kind: 'scan', name: 'scanner', version: 'v2' });
      const latestRevisionRenameSource: unknown = (await repository.getLastClassChange("mock-project"))?.classes?.[0]?.renameOf;
      assert.equal(latestRevisionRenameSource, 'Original');
      await repository.updateClassSnapshots("mock-project", [{
        name: 'Final',
        component: '',
        renameOf: 'Renamed',
        methods: first.methods,
        relations: [],
      }], { kind: 'scan', name: 'scanner', version: 'v3' });
      const reopened: FirestoreClassRepository = new FirestoreClassRepository(database, collection);
      const currentClassNamesAfterRenameChain: unknown = (await reopened.getClassSnapshots("mock-project")).map((item) : string => item.name);
      const expectedCurrentClassNames: unknown = ['Final'];
      assert.deepEqual(currentClassNamesAfterRenameChain, expectedCurrentClassNames);
      const guidRetainedAcrossRenameChain: unknown = (await reopened.getClassSnapshots("mock-project"))[0]?.nonCryptoGuid;
      assert.equal(guidRetainedAcrossRenameChain, id);
      const detailsForHistoricalNames: unknown = await reopened.getDetails("mock-project", ['Original', 'Renamed']);
      const noDetailsForHistoricalNames: unknown = [];
      assert.deepEqual(detailsForHistoricalNames, noDetailsForHistoricalNames);
      const history: ClassHistory[] = await reopened.getClassHistory("mock-project", ['Final']);
      const classRenameHistory: unknown = history[0]?.renames.map((item) : string[] => [item.from, item.to]);
      const expectedClassRenameHistory: unknown = [['Original', 'Renamed'], ['Renamed', 'Final']];
      assert.deepEqual(classRenameHistory, expectedClassRenameHistory);
      assert.equal(history[0]?.methods[0]?.history[0]?.origin.version, 'v1');
      const before: DatabaseClassChange | undefined = await reopened.getLastClassChange("mock-project");
      const updateUsingHistoricalClassName: Promise<unknown> = reopened.updateClassSnapshots("mock-project", [{ name: 'Original', component: '', methods: [], relations: [] }], { kind: 'user', name: 'tester', version: 'v4' });
      await assert.rejects(updateUsingHistoricalClassName);
      const updateRenamingUnknownClass: Promise<unknown> = reopened.updateClassSnapshots("mock-project", [{
        name: 'Missing',
        component: '',
        renameOf: 'Unknown',
        methods: [],
        relations: [],
      }], { kind: 'user', name: 'tester', version: 'v4' });
      await assert.rejects(updateRenamingUnknownClass);
      const lastChangeAfterRejectedRenames: unknown = await reopened.getLastClassChange("mock-project");
      assert.deepEqual(lastChangeAfterRejectedRenames, before);
      await reopened.updateClassSnapshots("mock-project", [{
        name: 'Final',
        component: '',
        state: 'deleted',
        methods: [],
        relations: []
      }], { kind: 'user', name: 'tester', version: 'v5' });
      const finalClassState: unknown = (await reopened.getClassSnapshots("mock-project"))[0]?.state;
      assert.equal(finalClassState, 'deleted');
      const finalMethodHistoryStatus: unknown = (await reopened.getClassHistory("mock-project", ['Final']))[0]?.methods[0]?.status;
      assert.equal(finalMethodHistoryStatus, 'deleted');
      const latestClassChangeStatus: unknown = (await reopened.getLastClassChange("mock-project"))?.classes?.[0]?.status;
      assert.equal(latestClassChangeStatus, 'deleted');
      const server: ReturnType<ReturnType<typeof createApp>['listen']> = createApp(reopened).listen(0, '127.0.0.1');
      try {
        await new Promise<void>((resolve) => server.once('listening', resolve));
        const address: ServerAddressT = server.address();
        // UNTRUST-ALLOW-UNLOGGED-THROW: This test precondition fails before the request exists; node:test records the thrown error and stack in the case result, so application logging would misclassify test setup as an app event.
        if (!address || typeof address === 'string') throw new Error("Expected the server to listen on a TCP port.");
        const response: Response = await loggedFetch(`http://127.0.0.1:${address.port}/api/mock-project/getClasses`);
        assert.equal(response.status, 200);
        const body: ClassResponse = await response.json() as ClassResponse;
        const returnedClassNamesAndStates: unknown = body.classes.map((item) : (string | undefined)[] => [item.name.exposeUnchecked(), item.state]);
        const expectedReturnedClassNamesAndStates: unknown = [['Final', 'deleted']];
        assert.deepEqual(returnedClassNamesAndStates, expectedReturnedClassNamesAndStates);
        assert.equal(body.lastChange.classes[0]?.status, 'deleted');
      } finally {
        await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve()));
      }
    } finally {
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_snapshots`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_metadata`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_revision_ids`));
      await database.recursiveDelete(database.collection(`projects/mock-project/${collection}_class_guids`));
      await database.terminate();
    }
  });
}
