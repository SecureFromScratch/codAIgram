import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loggedFetch } from '../../../dist/server_utils.js';
import { INITIAL_TESTS, UPDATED_TESTS, post, withServer } from '../support/inventory-history-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "returns prompt and description change histories by group and name",
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: "2026/11/15 09:35", text: "add a test: when updateTests is called - existing tests remain and are not duplicated, new tests are added, updated tests are updated and the last change data can be viewed when performing getTests. getTests will NOT return the prompts.\nanother test makes sure that he change/history can be viewed whe nusing getHistory.\nget history will recieve a list of test identifiers (names?) and for each test returns: prompts history, test description change history.\nNOTE that you will need different dto then the actual storage type.\nDTO should use vv's new schema ux." },
    ],
  },
};

interface HistoryEntry {
  when: string;
  text: string;
}
interface HistoryResult {
  group: string;
  name: string;
  prompts: HistoryEntry[];
  descriptions: HistoryEntry[];
}

export function registerInventoryHistoryQueryCase(): void {
  test(TEST_CASE_METADATA.title, async () => withServer(runServerFixtureBody0));
}


async function runServerFixtureBody0(base: string): Promise<void> {
  const initialInventoryUpdateStatus: number = (await post(base, 'updateTests', INITIAL_TESTS)).status;
  assert.equal(initialInventoryUpdateStatus, 200);
  const revisedInventoryUpdateStatus: number = (await post(base, 'updateTests', UPDATED_TESTS)).status;
  assert.equal(revisedInventoryUpdateStatus, 200);
  const repeatedInventoryUpdateStatus: number = (await post(base, 'updateTests', UPDATED_TESTS)).status;
  assert.equal(repeatedInventoryUpdateStatus, 200);
  const response: Response = await post(base, 'getHistory', [{ group: 'model', name: 'edit' }]);
  assert.equal(response.status, 200);
  const result: HistoryResult[] = await response.json() as HistoryResult[];
  assert.equal(result.length, 1);
  assert.equal(result[0]?.group, 'model');
  assert.equal(result[0]?.name, 'edit');
  const recordedPromptHistory: string[] | undefined = result[0]?.prompts.map((item: HistoryEntry): string => item.text);
  const expectedPromptHistory: string[] = ['first prompt', 'second prompt'];
  assert.deepEqual(recordedPromptHistory, expectedPromptHistory);
  const recordedDescriptionHistory: string[] | undefined = result[0]?.descriptions.map((item: HistoryEntry): string => item.text);
  const expectedDescriptionHistory: string[] = ['original', 'revised'];
  assert.deepEqual(recordedDescriptionHistory, expectedDescriptionHistory);
  const entries: readonly HistoryEntry[] = [...result[0]!.prompts, ...result[0]!.descriptions];
  const historyEntryTimestamps: string[] = entries.map((item: HistoryEntry): string => item.when);
  const allHistoryTimestampsAreValid: boolean = historyEntryTimestamps.every((timestamp: string): boolean => !Number.isNaN(Date.parse(timestamp)));
  assert.ok(allHistoryTimestampsAreValid);
}
