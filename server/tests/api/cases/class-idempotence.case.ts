import type { Origin } from '../support/class-history-support.js';
import type { ClassDto } from "../support/class-history-support.js";
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loggedFetch } from '../../../dist/server_utils.js';
import { SCAN, classData, initial, runWithServer, update } from '../support/class-history-support.js';
import { classDetailsFromJson, classDetailsFromResponseJson } from '../support/class-history-support.js';
import type { ClassHistory, CurrentClassDto, CurrentClassMethodWithArgumentsDto, CurrentClassOverloadWithArgumentsDto } from '../support/class-history-support.js';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { TestCaseMetadata } from '../../test-case-metadata.js';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "repeated identical updates retain the exact class and provenance",
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: "2026/11/15 09:35", text: "add server tests for updateClasses and getClasses.\nif i update the same class twice with exact same data - i get back exact same data.\nin the tests - for each member field and relationship - supply who is the origin of the information: \"scan\",. \"ai\", \"user\" + their name (user will be supplied from loggedin user, scan uwill use os username, ai will identify it self - this is not the tests responsibility but it should mock data) + supply a \"version\" tag (this will be a timestamp or freetext string).\ngetClasses returns  for each member field and relationship who performed the last change and whem).\nanother test: perform multiple updateClasses, each time use different \"who\" and version tags, and different types of changes: add fields, remove fields, add overloads, remove overloads. an optional field for \"methods\" (fields) and \"relationships\" is \"modifies\" - sending this field means this is a modification of an existing field (\"method\") / relationship / overload. for fields/relationship it will pass their name. for overloads - the flattened text of the overload it modifies.\ngetClassesHistory returns structures similar to getClasses, but includes the history of each \"method\", relationship, overload (note that this means an overload is no longer simply an array - it has to become an interface/structure)" },
    ],
  },
};

export function registerClassIdempotenceCase(): void {
  test(TEST_CASE_METADATA.title, async () => runWithServer(runServerFixtureBody0));
}


async function runServerFixtureBody0(base: string): Promise<void> {
  const input: ClassDto = initial();
  await update(base, input, SCAN);
  const first: ClassDetailsT[] = classDetailsFromResponseJson(await (await loggedFetch(`${base}/getClasses`)).json());
  await update(base, input, SCAN);
  const second: ClassDetailsT[] = classDetailsFromResponseJson(await (await loggedFetch(`${base}/getClasses`)).json());
  assert.deepEqual(second, first);
  const expectedIdempotentClassData: readonly ClassDetailsT[] = [classDetailsFromCurrentClassDto(classData(input))];
  assert.deepEqual(second, expectedIdempotentClassData);
  const historyResponse: Response = await loggedFetch(`${base}/getClassesHistory`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ classNames: ['Notebook'] }),
  });
  assert.equal(historyResponse.status, 200);
  const history: ClassHistory[] = await historyResponse.json() as ClassHistory[];
  const notebook: ClassHistory | undefined = history[0];
  assert.ok(notebook);
  const expectedScanOrigins: readonly Origin[] = [SCAN];
  for (const member of notebook.methods) {
    const memberOrigins: Origin[] = member.history.map((entry): Origin => entry.origin);
    assert.deepEqual(memberOrigins, expectedScanOrigins);
    const memberHistoryDatesAreValid: boolean = member.history.every((entry): boolean => !Number.isNaN(Date.parse(entry.when)));
    assert.ok(memberHistoryDatesAreValid);
  }
  for (const relation of notebook.relations) {
    const relationOrigins: Origin[] = relation.history.map((entry): Origin => entry.origin);
    assert.deepEqual(relationOrigins, expectedScanOrigins);
    const relationHistoryDatesAreValid: boolean = relation.history.every((entry): boolean => !Number.isNaN(Date.parse(entry.when)));
    assert.ok(relationHistoryDatesAreValid);
  }
}

function classDetailsFromCurrentClassDto(value: CurrentClassDto): ClassDetailsT {
  const methods: CurrentClassMethodWithArgumentsDto[] = value.methods.map((member): CurrentClassMethodWithArgumentsDto => ({
    name: member.name,
    overloads: member.overloads.map((args): CurrentClassOverloadWithArgumentsDto => ({ args })),
  }));
  return classDetailsFromJson({
    name: value.name,
    component: value.component,
    methods,
    relations: value.relations,
  });
}
