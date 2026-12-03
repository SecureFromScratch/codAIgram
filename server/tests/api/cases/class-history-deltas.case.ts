import type { Origin } from '../support/class-history-support.js';
import type { HistoryMemberT, HistoryRelationT } from "../support/class-history-support.js";
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loggedFetch } from '../../../dist/server_utils.js';
import { AI, SCAN, USER, classData, initial, runWithServer, update } from '../support/class-history-support.js';
import type { ClassDto, ClassHistory, CurrentClassDto } from '../support/class-history-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';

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
      methods: [
        {
          name: 'heading',
          modifies: 'title',
          origin: AI,
          overloads: [{
            args: [{ arg: '+RW', t: 'string' }],
            origin: AI,
            modifies: '+RO: string'
          }]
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
        origin: AI
      }],
      
    };
    await update(base, second, AI);
    const third: ClassDto = {
      name: 'Notebook',
      methods: [{
        name: 'find',
        origin: USER,
        overloads: [{ args: [{ arg: 'index', t: 'number' }], origin: AI }]
      }],
      relations: [],
      
    };
    await update(base, third, USER);
    const current: CurrentClassDto[] = (await (await loggedFetch(`${base}/getClasses`)).json() as { classes: CurrentClassDto[] }).classes;
        const assertionValue1: unknown = [classData(third)];
assert.deepEqual(current, assertionValue1);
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
        const assertionValue2: unknown = heading && find && entries;
assert.ok(assertionValue2);
    assert.equal(heading.status, 'deleted');
    assert.equal(entries.status, 'deleted');
    assert.equal(find.status, 'active');
        const assertionValue3: unknown = heading.history.map((item) : Origin => item.origin);
const assertionValue4: unknown = [SCAN, AI, USER];
assert.deepEqual(assertionValue3, assertionValue4);
        const assertionValue5: unknown = entries.history.map((item) : Origin => item.origin);
const assertionValue6: unknown = [SCAN, AI, USER];
assert.deepEqual(assertionValue5, assertionValue6);
        const assertionValue7: unknown = heading.history.every((item) : unknown => !Number.isNaN(Date.parse(item.when)));
assert.ok(assertionValue7);
        const assertionValue8: unknown = entries.history.every((item) : unknown => !Number.isNaN(Date.parse(item.when)));
assert.ok(assertionValue8);
        const assertionValue9: unknown = find.overloads.some((item) : unknown => item.args[0]?.arg === 'name');
assert.ok(assertionValue9);
        const assertionValue10: unknown = find.overloads.some((item) : unknown => item.args[0]?.arg === 'index');
assert.ok(assertionValue10);
        const assertionValue11: unknown = find.overloads.find((item) : unknown => item.args[0]?.arg === 'name')?.status;
assert.equal(assertionValue11, 'deleted');
        const assertionValue12: unknown = find.overloads.find((item) : unknown => item.args[0]?.arg === 'index')?.status;
assert.equal(assertionValue12, 'active');
        const assertionValue13: unknown = find.overloads.find((item) : unknown => item.args[0]?.arg === 'name')?.history.map((item) : Origin => item.origin);
const assertionValue14: unknown = [SCAN, USER];
assert.deepEqual(assertionValue13, assertionValue14);
        const assertionValue15: unknown = find.overloads.find((item) : unknown => item.args[0]?.arg === 'index')?.history.map((item) : Origin => item.origin);
const assertionValue16: unknown = [AI];
assert.deepEqual(assertionValue15, assertionValue16);
  }
