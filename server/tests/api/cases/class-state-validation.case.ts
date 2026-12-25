import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loggedFetch } from '../../../dist/server_utils.js';
import { runWithServer } from '../support/class-history-support.js';
import { classResponseFromJson } from '../support/class-history-support.js';
import type { ClassResponse } from '../support/class-history-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "accepts the optional partial state and validates state values",
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/16 10:45', text: 'updateClasses should support that a class update is a rename by having an optional field renameOf: <old class name>. this should enable tracing that class historically when going from present time backwards. for deletions - rename the isPartial field to an optional "state". it can be "partial", "deleted" or missing.' },
    ],
  },
};

type StateValidationCaseT = readonly ["partial" | "unknown", 200 | 400];

export function registerClassStateValidationCase(): void {
  test(TEST_CASE_METADATA.title, async () => runWithServer(runServerFixtureBody0));
}


async function runServerFixtureBody0(base: string): Promise<void> {
  const stateCases: readonly StateValidationCaseT[] = [['partial', 200], ['unknown', 400]];
  const stateChecks: Promise<void> = stateCases.reduce<Promise<void>>(
    async (previous: Promise<void>, stateCase: StateValidationCaseT) : Promise<void> => {
    await previous;
    await validateState(base, stateCase);
    },
    Promise.resolve(),
  );
  await stateChecks;
  const current: ClassResponse = classResponseFromJson(await (await loggedFetch(`${base}/getClasses`)).json());
  assert.equal(current.classes[0]?.state, 'partial');
  const currentClassesOmitLegacyIsPartialField: boolean = current.classes.every((item) : unknown => !('isPartial' in item));
  assert.ok(currentClassesOmitLegacyIsPartialField);
  const historyResponse: Response = await loggedFetch(`${base}/getClassesHistory`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ classNames: ['Example'] }),
  });
  const histories: { state?: string }[] = await historyResponse.json() as { state?: string }[];
  assert.equal(histories[0]?.state, 'partial');
  const classHistoriesOmitLegacyIsPartialField: boolean = histories.every((item) : unknown => !('isPartial' in item));
  assert.ok(classHistoriesOmitLegacyIsPartialField);
  const legacy: Response = await loggedFetch(`${base}/updateClasses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin: { kind: 'scan', name: 'scanner', version: 'v2' },
      classes: [{ name: 'Old', methods: [], relations: [], isPartial: true }]
        }),
  });
  assert.equal(legacy.status, 400);
}

async function validateState(base: string, stateCase: StateValidationCaseT): Promise<void> {
  const [state, expected]: StateValidationCaseT = stateCase;
  const response: Response = await loggedFetch(`${base}/updateClasses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin: { kind: 'scan', name: 'scanner', version: 'v1' },
      classes: [{ name: 'Example', methods: [], relations: [], state }],
    }),
  });
  assert.equal(response.status, expected);
}
