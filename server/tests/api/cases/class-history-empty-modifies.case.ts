import type { Origin } from '../support/class-history-support.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loggedFetch } from '../../../dist/server_utils.js';
import { AI, SCAN, USER, classData, initial, runWithServer, update } from '../support/class-history-support.js';
import type { ClassDto, ClassHistory } from '../support/class-history-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "modifies a zero-argument overload and an unnamed relationship",
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: "2026/11/15 09:35", text: "add server tests for updateClasses and getClasses.\nif i update the same class twice with exact same data - i get back exact same data.\nin the tests - for each member field and relationship - supply who is the origin of the information: \"scan\",. \"ai\", \"user\" + their name (user will be supplied from loggedin user, scan uwill use os username, ai will identify it self - this is not the tests responsibility but it should mock data) + supply a \"version\" tag (this will be a timestamp or freetext string).\ngetClasses returns  for each member field and relationship who performed the last change and whem).\nanother test: perform multiple updateClasses, each time use different \"who\" and version tags, and different types of changes: add fields, remove fields, add overloads, remove overloads. an optional field for \"methods\" (fields) and \"relationships\" is \"modifies\" - sending this field means this is a modification of an existing field (\"method\") / relationship / overload. for fields/relationship it will pass their name. for overloads - the flattened text of the overload it modifies.\ngetClassesHistory returns structures similar to getClasses, but includes the history of each \"method\", relationship, overload (note that this means an overload is no longer simply an array - it has to become an interface/structure)" },
    ],
  },
};

export function registerClassHistoryEmptyModifiesCase(): void {
  test(TEST_CASE_METADATA.title, async () => runWithServer(runServerFixtureBody0));
}


async function runServerFixtureBody0(base: string): Promise<void> {
  const original: ClassDto = {
    name: 'Notebook',
    component: '',
    methods: [{
      name: 'find',
      origin: SCAN,
      overloads: [{ args: [], origin: SCAN }]
      }],
    relations: [{
      kind: 'OWNS',
      name: '',
      target: 'Page',
      many: true,
      origin: SCAN
      }],
      
  };
  const changed: ClassDto = {
    name: 'Notebook',
    component: '',
    methods: [{
      name: 'find',
      origin: USER,
      overloads: [{
        args: [{ arg: 'key', t: 'string' }],
        modifies: '',
        origin: USER
        }]
      }],
    relations: [{
      kind: 'OWNS',
      name: 'pages',
      modifies: '',
      target: 'Page',
      many: true,
      origin: USER
      }],
      
  };
  await update(base, original, SCAN);
  await update(base, changed, USER);
  const response: Response = await loggedFetch(`${base}/getClassesHistory`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ classNames: ['Notebook'] }),
  });
  assert.equal(response.status, 200);
  const classes: ClassHistory[] = await response.json() as ClassHistory[];
  assert.equal(classes[0]?.methods[0]?.overloads.length, 1);
  const overloadChangeOrigins: Origin[] | undefined = classes[0]?.methods[0]?.overloads[0]?.history.map((item) : Origin => item.origin);
  const expectedChangeOrigins: Origin[] = [SCAN, USER];
  assert.deepEqual(overloadChangeOrigins, expectedChangeOrigins);
  const relationChangeOrigins: Origin[] | undefined = classes[0]?.relations[0]?.history.map((item) : Origin => item.origin);
  assert.deepEqual(relationChangeOrigins, expectedChangeOrigins);
  assert.equal(classes[0]?.relations[0]?.name, 'pages');
}
