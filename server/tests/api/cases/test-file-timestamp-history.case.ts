import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import { loggedFetch } from '../../../dist/server_utils.js';
import { post, withServer } from '../support/inventory-history-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'updates a test file timestamp without adding a history change',
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'Add a server API test proving updateTests stores a changed test file timestamp but does not record a prompt or description history change.' },
    ],
  },
};

interface TestSummary {
  readonly group: string;
  readonly name: string;
  readonly description: string;
  readonly lastChangedAt: string;
  readonly modifiedAt?: string;
}

interface HistoryEntry {
  readonly when: string;
  readonly text: string;
}
interface TestHistory {
  readonly group: string;
  readonly name: string;
  readonly prompts: readonly HistoryEntry[];
  readonly descriptions: readonly HistoryEntry[];
}

export function registerTestFileTimestampHistoryCase(): void {
  test(TEST_CASE_METADATA.title, async () => withServer(runServerFixtureBody0));
}


async function runServerFixtureBody0(base: string): Promise<void> {
    const original: {
      group: string;
      name: string;
      description: string;
      prompt: string;
      sourceFile: { workspaceFolder: string; path: string };
      modifiedAt: string;
    } = {
      group: 'model',
      name: 'parse',
      description: 'parses a model',
      prompt: 'Keep the existing prompt.',
      sourceFile: {
        workspaceFolder: 'mock-project',
        path: 'tests/model/parse.case.ts'
      },
      modifiedAt: '2026-11-28T18:42:17.000Z',
    };
    const firstUpdate: Response = await post(base, 'updateTests', [original]);
    assert.equal(firstUpdate.status, 200);

    const initialHistoryResponse: Response = await post(base, 'getHistory', [{ group: original.group, name: original.name }]);
    assert.equal(initialHistoryResponse.status, 200);
    const initialHistory: TestHistory[] = await initialHistoryResponse.json() as TestHistory[];
    assert.equal(initialHistory.length, 1);

    const updated: typeof original = { ...original, modifiedAt: '2026-11-29T09:15:32.000Z' };
    const secondUpdate: Response = await post(base, 'updateTests', [updated]);
    assert.equal(secondUpdate.status, 200);

    const testsResponse: Response = await loggedFetch(`${base}/getTests`);
    assert.equal(testsResponse.status, 200);
    const tests: TestSummary[] = await testsResponse.json() as TestSummary[];
    const storedTest: TestSummary | undefined = tests.find((item: TestSummary) : unknown => item.group === original.group && item.name === original.name);
    assert.ok(storedTest);
    assert.equal(storedTest.modifiedAt, updated.modifiedAt);

    const updatedHistoryResponse: Response = await post(base, 'getHistory', [{ group: original.group, name: original.name }]);
    assert.equal(updatedHistoryResponse.status, 200);
    const updatedHistory: TestHistory[] = await updatedHistoryResponse.json() as TestHistory[];
    assert.deepEqual(updatedHistory, initialHistory, 'a file timestamp change should not add history entries');
    assert.equal(storedTest.lastChangedAt, initialHistory[0]?.descriptions[0]?.when, 'the test content change timestamp should remain unchanged');
  }
