import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loggedFetch } from '../../../dist/server_utils.js';
import { AI, SCAN, initial, runWithServer, update } from '../support/class-history-support.js';
import type { ClassDto, Origin } from '../support/class-history-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'getClasses reports the latest class change within its project',
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/16 09:35', text: 'add a server api test: getClasses returns correct LAST CHANGE originator, versiontag, actual change time on server (added by server in updateClasses or metadata from firestore (if available). LAST CHANGE here means actual whole database last change - not per class.' },
    ],
  },
};

interface ClassesResponse {
  classes: ClassDto[];
  lastChange?: { origin: Origin; changedAt: string };
}

export function registerClassGlobalLastChangeCase(): void {
  test(TEST_CASE_METADATA.title, async () => runWithServer(runServerFixtureBody0));
}


async function runServerFixtureBody0(base: string): Promise<void> {
  const empty: ClassesResponse = await (await loggedFetch(`${base}/getClasses`)).json() as ClassesResponse;
  const expectedEmptyClassInventory: ClassDto[] = [];
  assert.deepEqual(empty.classes, expectedEmptyClassInventory);
  const emptyResponseOmitsLastChange: boolean = !('lastChange' in empty);
  assert.ok(emptyResponseOmitsLastChange);
  const first: ClassDto = initial();
  await update(base, first, SCAN);
  const before: number = Date.now();
  const second: ClassDto = { 
    name: 'Other', 
    component: '', 
    methods: [], 
    relations: [], };
  await update(base, second, AI);
  const after: number = Date.now();
  const result: ClassesResponse = await (await loggedFetch(`${base}/getClasses`)).json() as ClassesResponse;
  const returnedClassNames: string[] = result.classes.map((item: ClassDto) : string => item.name);
  const expectedReturnedClassNames: string[] = ['Notebook', 'Other'];
  assert.deepEqual(returnedClassNames, expectedReturnedClassNames);
  const responseOmitsInternalClassIds: boolean = result.classes.every((item: ClassDto) : unknown => !('nonCryptoGuid' in item));
  assert.ok(responseOmitsInternalClassIds);
  assert.ok(result.lastChange);
  assert.deepEqual(result.lastChange.origin, AI);
  const changedAt: number = Date.parse(result.lastChange.changedAt);
  const lastChangeTimeIsWithinUpdateWindow: boolean = changedAt >= before && changedAt <= after;
  assert.ok(lastChangeTimeIsWithinUpdateWindow);
  await update(base, second, SCAN);
  const unchanged: ClassesResponse = await (await loggedFetch(`${base}/getClasses`)).json() as ClassesResponse;
  assert.deepEqual(unchanged.lastChange, result.lastChange);
  const testsUpdate: Response = await loggedFetch(`${base}/updateTests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([{
      group: 'sample',
      name: 'test',
      description: 'A test',
      prompt: 'Test it'
      }]),
  });
  assert.equal(testsUpdate.status, 200);
  const afterTests: ClassesResponse = await (await loggedFetch(`${base}/getClasses`)).json() as ClassesResponse;
  assert.deepEqual(afterTests.lastChange, result.lastChange);
}
