import type { Origin } from '../support/class-history-support.js';
import type { HistoryMemberT, HistoryRelationT } from "../support/class-history-support.js";
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loggedFetch } from '../../../dist/server_utils.js';
import { AI, SCAN, USER, classData, classDetailsFromJson, classDetailsFromResponseJson, initial, runWithServer, update } from '../support/class-history-support.js';
import type { ClassDto, ClassHistory, CurrentClassDto, CurrentClassMethodWithArgumentsDto, CurrentClassOverloadWithArgumentsDto } from '../support/class-history-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "retains member, relation and overload histories across additions, removals and replacements",
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: "2026/11/15 09:35", text: "add server tests for updateClasses and getClasses.\nif i update the same class twice with exact same data - i get back exact same data.\nin the tests - for each member field and relationship - supply who is the origin of the information: \"scan\",. \"ai\", \"user\" + their name (user will be supplied from loggedin user, scan uwill use os username, ai will identify it self - this is not the tests responsibility but it should mock data) + supply a \"version\" tag (this will be a timestamp or freetext string).\ngetClasses returns  for each member field and relationship who performed the last change and whem).\nanother test: perform multiple updateClasses, each time use different \"who\" and version tags, and different types of changes: add fields, remove fields, add overloads, remove overloads. an optional field for \"methods\" (fields) and \"relationships\" is \"modifies\" - sending this field means this is a modification of an existing field (\"method\") / relationship / overload. for fields/relationship it will pass their name. for overloads - the flattened text of the overload it modifies.\ngetClassesHistory returns structures similar to getClasses, but includes the history of each \"method\", relationship, overload (note that this means an overload is no longer simply an array - it has to become an interface/structure)" },
    ],
  },
};

export function registerClassHistoryDeltasCase(): void {
  test(TEST_CASE_METADATA.title, async () => runWithServer(runServerFixtureBody0));
}


async function runServerFixtureBody0(base: string): Promise<void> {
  await update(base, initial(), SCAN);
  const second: ClassDto = {
    name: 'Notebook',
    component: '',
    methods: [
      {
        name: 'heading',
        modifies: 'title',
        origin: AI,
        overloads: [{ args: [{ arg: '+RW', t: 'string' }], origin: AI }],
      },
      {
        name: 'find',
        origin: AI,
        overloads: [{ args: [{ arg: 'name', t: 'string' }], origin: SCAN }, { args: [{ arg: 'index', t: 'number' }], origin: AI }]
      },
      {
        name: 'size',
        origin: AI,
        overloads: [{ args: [{ arg: '+RO', t: 'number' }], origin: AI }]
      },
    ],
    relations: [{
      kind: 'REF',
      name: 'entries',
      modifies: 'pages',
      target: 'Page',
      many: true,
      origin: AI,
    }],
  };
  await update(base, second, AI);
  const third: ClassDto = {
    name: 'Notebook',
    component: '',
    methods: [{
      name: 'find',
      origin: USER,
      overloads: [{ args: [{ arg: 'index', t: 'number' }], origin: AI }],
    }],
    relations: [],
  };
  await update(base, third, USER);
  const current: readonly ClassDetailsT[] = classDetailsFromResponseJson(await (await loggedFetch(`${base}/getClasses`)).json());
  const currentClassData: CurrentClassDto = classData(third);
  const projectedMethods: CurrentClassMethodWithArgumentsDto[] = currentClassData.methods.map((member): CurrentClassMethodWithArgumentsDto => ({
    name: member.name,
    overloads: member.overloads.map((args): CurrentClassOverloadWithArgumentsDto => ({ args })),
  }));
  const expectedCurrentClassAfterUpdate: unknown = [classDetailsFromJson({
    name: currentClassData.name,
    component: currentClassData.component,
    methods: projectedMethods,
    relations: currentClassData.relations,
  })];
  assert.deepEqual(current, expectedCurrentClassAfterUpdate);
  const response: Response = await loggedFetch(`${base}/getClassesHistory`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ classNames: ['Notebook'] }),
  });
  assert.equal(response.status, 200);
  const classes: ClassHistory[] = await response.json() as ClassHistory[];
  const record: ClassHistory | undefined = classes.find((item) : unknown => item.name === 'Notebook');
  assert.ok(record);
  const heading: HistoryMemberT | undefined = record.methods.find((item) : unknown => item.name === 'heading');
  const find: HistoryMemberT | undefined = record.methods.find((item) : unknown => item.name === 'find');
  const entries: HistoryRelationT | undefined = record.relations.find((item) : unknown => item.name === 'entries');
  assert.ok(heading && find && entries);
  assert.equal(heading.status, 'deleted');
  assert.equal(entries.status, 'deleted');
  assert.equal(find.status, 'active');
  const headingOriginHistory: unknown = heading.history.map((item) : Origin => item.origin);
  const expectedMemberOriginHistory: unknown = [SCAN, AI, USER];
  assert.deepEqual(headingOriginHistory, expectedMemberOriginHistory);
  const entriesOriginHistory: unknown = entries.history.map((item) : Origin => item.origin);
  assert.deepEqual(entriesOriginHistory, expectedMemberOriginHistory);
  const everyHeadingTimestampIsValid: unknown = heading.history.every((item) : unknown => !Number.isNaN(Date.parse(item.when)));
  assert.ok(everyHeadingTimestampIsValid);
  const everyEntriesTimestampIsValid: unknown = entries.history.every((item) : unknown => !Number.isNaN(Date.parse(item.when)));
  assert.ok(everyEntriesTimestampIsValid);
  const nameOverloadRemainsInHistory: unknown = find.overloads.some((item) : unknown => item.args[0]?.arg === 'name');
  assert.ok(nameOverloadRemainsInHistory);
  const indexOverloadRemainsInHistory: unknown = find.overloads.some((item) : unknown => item.args[0]?.arg === 'index');
  assert.ok(indexOverloadRemainsInHistory);
  const nameOverloadHistoryStatus: unknown = find.overloads.find((item) : unknown => item.args[0]?.arg === 'name')?.status;
  assert.equal(nameOverloadHistoryStatus, 'deleted');
  const indexOverloadHistoryStatus: unknown = find.overloads.find((item) : unknown => item.args[0]?.arg === 'index')?.status;
  assert.equal(indexOverloadHistoryStatus, 'active');
  const nameOverloadOriginHistory: unknown = find.overloads.find((item) : unknown => item.args[0]?.arg === 'name')?.history.map((item) : Origin => item.origin);
  const expectedNameOverloadOrigins: unknown = [SCAN, USER];
  assert.deepEqual(nameOverloadOriginHistory, expectedNameOverloadOrigins);
  const indexOverloadOriginHistory: unknown = find.overloads.find((item) : unknown => item.args[0]?.arg === 'index')?.history.map((item) : Origin => item.origin);
  const expectedIndexOverloadOrigins: unknown = [AI];
  assert.deepEqual(indexOverloadOriginHistory, expectedIndexOverloadOrigins);
}
