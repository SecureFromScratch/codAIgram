import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loggedFetch } from '../../../dist/server_utils.js';
import { runWithServer } from '../support/class-history-support.js';
import type { ClassResponse } from '../support/class-history-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';
import type { ClassHistory, ClassUpdate } from '../../../dist/class-revision.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'renames and deletes a class while retaining its history',
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/16 10:45', text: 'updateClasses should support that a class update is a rename by having an optional field renameOf: <old class name>. this should enable tracing that class historically when going from present time backwards. for deletions - rename the isPartial field to an optional "state". it can be "partial", "deleted" or missing.' },
    ],
  },
};

export function registerClassRenameDeleteCase(): void {
  test(TEST_CASE_METADATA.title, async () => runWithServer(runServerFixtureBody0));
}


async function runServerFixtureBody0(base: string): Promise<void> {
      async function update(value: unknown, version: string): Promise<void> {
        const response: Response = await loggedFetch(`${base}/updateClasses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            origin: { kind: 'scan', name: 'scanner', version }, 
            classes: [value] 
          }),
        });
        assert.equal(response.status, 200);
      }
      const methods: ClassUpdate['methods'] = [{ 
        name: 'find', 
        overloads: [{ args: [{ arg: 'name', t: 'string' }] }] 
      }];
      await update({ 
        name: 'Original', 
        methods, 
        relations: [], 
        state: 'partial' 
      }, 'v1');
      await update({ 
        name: 'Renamed', 
        renameOf: 'Original', 
        methods, 
        relations: [] 
      }, 'v2');
      let current: ClassResponse = await (await loggedFetch(`${base}/getClasses`)).json() as ClassResponse;
            const assertionValue1: unknown = current.classes.map((item) : string => item.name);
const assertionValue2: unknown = ['Renamed'];
assert.deepEqual(assertionValue1, assertionValue2);
            const assertionValue3: unknown = current.classes[0] && "state" in current.classes[0];
assert.equal(assertionValue3, false);
      assert.equal(current.lastChange.classes[0]?.renameOf, 'Original');
      await update({ 
        name: 'Renamed', 
        methods: [], 
        relations: [], 
        state: 'deleted' 
      }, 'v3');
      current = await (await loggedFetch(`${base}/getClasses`)).json() as ClassResponse;
      assert.equal(current.classes[0]?.state, 'deleted');
      assert.equal(current.lastChange.classes[0]?.status, 'deleted');
      const response: Response = await loggedFetch(`${base}/getClassesHistory`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classNames: ['Renamed'] }),
      });
      assert.equal(response.status, 200);
      const history: ClassHistory[] = await response.json() as ClassHistory[];
      assert.equal(history[0]?.name, 'Renamed');
            const assertionValue4: unknown = history[0]?.renames.map((item) : string[] => [item.from, item.to, item.origin.version]);
const assertionValue5: unknown = [['Original', 'Renamed', 'v2']];
assert.deepEqual(assertionValue4, assertionValue5);
            const assertionValue6: unknown = history[0]?.methods.find((item) : unknown => item.name === 'find')?.history.map((item) : string => item.origin.version);
const assertionValue7: unknown = ['v1', 'v3'];
assert.deepEqual(assertionValue6, assertionValue7);
    }
