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
          renameOf: 'Original',
          methods: first.methods,
          relations: [],
        }], { kind: 'ai', name: 'model', version: 'v2' });
                const assertionValue1: unknown = (await repository.getLastClassChange("mock-project"))?.classes?.[0]?.renameOf;
assert.equal(assertionValue1, 'Original');
        await repository.updateClassSnapshots("mock-project", [{
          name: 'Final',
          renameOf: 'Renamed',
          methods: first.methods,
          relations: [],
        }], { kind: 'scan', name: 'scanner', version: 'v3' });
        const reopened: FirestoreClassRepository = new FirestoreClassRepository(database, collection);
                const assertionValue2: unknown = (await reopened.getClassSnapshots("mock-project")).map((item) : string => item.name);
const assertionValue3: unknown = ['Final'];
assert.deepEqual(assertionValue2, assertionValue3);
                const assertionValue4: unknown = (await reopened.getClassSnapshots("mock-project"))[0]?.nonCryptoGuid;
assert.equal(assertionValue4, id);
                const assertionValue5: unknown = await reopened.getDetails("mock-project", ['Original', 'Renamed']);
const assertionValue6: unknown = [];
assert.deepEqual(assertionValue5, assertionValue6);
        const history: ClassHistory[] = await reopened.getClassHistory("mock-project", ['Final']);
                const assertionValue7: unknown = history[0]?.renames.map((item) : string[] => [item.from, item.to]);
const assertionValue8: unknown = [['Original', 'Renamed'], ['Renamed', 'Final']];
assert.deepEqual(assertionValue7, assertionValue8);
        assert.equal(history[0]?.methods[0]?.history[0]?.origin.version, 'v1');
        const before: DatabaseClassChange | undefined = await reopened.getLastClassChange("mock-project");
                const assertionValue9: unknown = reopened.updateClassSnapshots("mock-project", [{ name: 'Original', methods: [], relations: [] }], origin);
await assert.rejects(assertionValue9);
        const assertionValue10: unknown = reopened.updateClassSnapshots("mock-project", [{
          name: 'Missing',
          renameOf: 'Unknown',
          methods: [],
          relations: [],
        }], origin);
await assert.rejects(assertionValue10);
                const assertionValue11: unknown = await reopened.getLastClassChange("mock-project");
assert.deepEqual(assertionValue11, before);
        await reopened.updateClassSnapshots("mock-project", [{ 
          name: 'Final', 
          state: 'deleted', 
          methods: [], 
          relations: [] 
        }], { kind: 'scan', name: 'scanner', version: 'v4' });
                const assertionValue12: unknown = (await reopened.getClassSnapshots("mock-project"))[0]?.state;
assert.equal(assertionValue12, 'deleted');
                const assertionValue13: unknown = (await reopened.getClassHistory("mock-project", ['Final']))[0]?.methods[0]?.status;
assert.equal(assertionValue13, 'deleted');
                const assertionValue14: unknown = (await reopened.getLastClassChange("mock-project"))?.classes?.[0]?.status;
assert.equal(assertionValue14, 'deleted');
        const server: ReturnType<ReturnType<typeof createApp>['listen']> = createApp(reopened).listen(0, '127.0.0.1');
        try {
          await new Promise<void>((resolve) => server.once('listening', resolve));
          const address: ServerAddressT = server.address();
                    const assertionValue15: unknown = address && typeof address !== 'string';
assert.ok(assertionValue15);
        const response: Response = await loggedFetch(`http://127.0.0.1:${address.port}/api/mock-project/getClasses`);
          assert.equal(response.status, 200);
          const body: ClassResponse = await response.json() as ClassResponse;
                    const assertionValue16: unknown = body.classes.map((item) : (string | undefined)[] => [item.name, item.state]);
const assertionValue17: unknown = [['Final', 'deleted']];
assert.deepEqual(assertionValue16, assertionValue17);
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
