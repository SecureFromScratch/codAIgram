import assert from 'node:assert/strict';
import type { Server } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../../dist/app.js';
import { MemoryClassRepository } from '../../dist/memory-class-repository.js';
import { loggedFetch } from '../../dist/server_utils.js';
import type { TestCaseMetadata } from '../test-case-metadata.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'returns test source and flow file metadata from the inventory API',
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/29 00:00', text: 'Add API coverage proving source and generated-flow locations plus the recorded file modification time are returned with test inventory, and traversal paths are rejected.' },
    ],
  },
};

interface TestFileLocation {
  workspaceFolder: string;
  path: string;
}

interface TestUpdate {
  group: string;
  name: string;
  description: string;
  prompt: string;
  sourceFile: TestFileLocation;
  modifiedAt: string;
  flowFile: TestFileLocation;
}

interface TestInventoryEntry {
  group: string;
  name: string;
  description: string;
  sourceFile?: TestFileLocation;
  modifiedAt?: string;
  flowFile?: TestFileLocation;
  lastChangedAt: string;
}

export function registerFlowInventoryCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const server: ReturnType<ReturnType<typeof createApp>['listen']> = createApp(new MemoryClassRepository()).listen(0, '127.0.0.1');
    try {
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const address: ReturnType<Server['address']> = server.address();
      assert.ok(address && typeof address !== 'string');
      const baseUrl: string = `http://127.0.0.1:${String(address.port)}/api/mock-project`;
      const testInfo: TestUpdate = {
        group: 'model',
        name: 'parse',
        description: 'parses a model',
        prompt: 'Test parsing.',
        sourceFile: {
          workspaceFolder: 'source project',
          path: 'src/cases/parse.case.ts',
        },
        modifiedAt: '2026-11-29T00:00:00.000Z',
        flowFile: {
          workspaceFolder: 'source project',
          path: 'src/cases/parse.case.flow.json',
        },
      };

      const update: Response = await loggedFetch(`${baseUrl}/updateTests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify([testInfo]),
      });
      assert.equal(update.status, 200);

      const read: Response = await loggedFetch(`${baseUrl}/getTests`);
      const entries: TestInventoryEntry[] = await read.json() as TestInventoryEntry[];
      const entry: TestInventoryEntry | undefined = entries.find((item: TestInventoryEntry): boolean => item.group === 'model' && item.name === 'parse');
      assert.deepEqual(entry?.sourceFile, testInfo.sourceFile);
      assert.equal(entry?.modifiedAt, testInfo.modifiedAt);
      assert.deepEqual(entry?.flowFile, testInfo.flowFile);
      assert.ok(entry);

      const updatedMetadata: TestUpdate = { ...testInfo, modifiedAt: '2026-11-29T00:01:00.000Z' };
      await loggedFetch(`${baseUrl}/updateTests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify([updatedMetadata]),
      });
      const refreshed: Response = await loggedFetch(`${baseUrl}/getTests`);
      const refreshedEntries: typeof entries = await refreshed.json() as typeof entries;
      const refreshedEntry: TestInventoryEntry | undefined = refreshedEntries.find((item: TestInventoryEntry): boolean => item.group === 'model' && item.name === 'parse');
      assert.equal(refreshedEntry?.modifiedAt, updatedMetadata.modifiedAt);
      assert.equal(refreshedEntry?.lastChangedAt, entry.lastChangedAt);

      const invalidTest: TestUpdate = {
        group: testInfo.group,
        name: testInfo.name,
        description: testInfo.description,
        prompt: testInfo.prompt,
        sourceFile: testInfo.sourceFile,
        modifiedAt: testInfo.modifiedAt,
        flowFile: {
          workspaceFolder: testInfo.flowFile.workspaceFolder,
          path: '../outside.case.flow.json',
        },
      };
      const unsafeUpdate: Response = await loggedFetch(`${baseUrl}/updateTests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify([invalidTest]),
      });
      assert.equal(unsafeUpdate.status, 400);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve()));
    }
  });
}
