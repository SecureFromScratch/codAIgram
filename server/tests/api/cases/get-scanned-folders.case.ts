import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from 'node:assert/strict';
import type { Server } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../../../dist/app.js';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';
import type { ScannedFolderRecord } from '../../../dist/memory-repository.js';
import { loggedFetch } from '../../../dist/server_utils.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'returns current and removed scan folders for the requested project',
  testType: 'webapi',
  prompt: { availability: 'available', history: [] },
};

export function registerGetScannedFoldersCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const repository: MemoryClassRepository = new MemoryClassRepository();
    const server: ReturnType<ReturnType<typeof createApp>['listen']> = createApp(repository).listen(0, '127.0.0.1');
    try {
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const address: ReturnType<Server['address']> = server.address();
      // UNTRUST-ALLOW-UNLOGGED-THROW: This local server binding invariant fails before any request is made, and the test runner reports this explicit setup message directly without another logging boundary.
      if (!address || typeof address === 'string') throw new Error('Expected the server to listen on a TCP port.');
      const base: string = `http://127.0.0.1:${String(address.port)}/api/mock-project`;
      const firstUpdate: Response = await loggedFetch(`${base}/updateScannedFolders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folders: ['src/client', 'src/shared'] }),
      });
      assert.equal(firstUpdate.status, 200);
      const initialResponse: Response = await loggedFetch(`${base}/getScannedFolders`);
      assert.equal(initialResponse.status, 200);
      const initialFolders: ScannedFolderRecord[] = await initialResponse.json() as ScannedFolderRecord[];
      const initialFolderPaths: string[] = initialFolders.map((folder: ScannedFolderRecord): string => folder.path);
      assert.deepEqual(initialFolderPaths, ['src/client', 'src/shared']);
      const initialScanTimes: string[] = initialFolders.flatMap((folder: ScannedFolderRecord): string[] => typeof folder.lastScanned === 'string' ? [folder.lastScanned] : []);
      assert.equal(initialScanTimes.length, initialFolders.length);
      const initialScanTimesAreValid: boolean = initialScanTimes.every((scanTime: string): boolean => Number.isFinite(Date.parse(scanTime)));
      assert.equal(initialScanTimesAreValid, true);

      const updateResponse: Response = await loggedFetch(`${base}/updateScannedFolders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folders: ['src/shared', 'src/bridge-protocol'] }),
      });
      assert.equal(updateResponse.status, 200);
      const updatedResponse: Response = await loggedFetch(`${base}/getScannedFolders`);
      assert.equal(updatedResponse.status, 200);
      const updatedFolders: ScannedFolderRecord[] = await updatedResponse.json() as ScannedFolderRecord[];
      const updatedFolderPaths: string[] = updatedFolders.map((folder: ScannedFolderRecord): string => folder.path);
      assert.deepEqual(updatedFolderPaths, ['src/bridge-protocol', 'src/client', 'src/shared']);
      const currentFolderRecords: ScannedFolderRecord[] = updatedFolders.filter((folder: ScannedFolderRecord) : boolean => folder.lastScanned !== undefined);
      const removedFolderRecords: ScannedFolderRecord[] = updatedFolders.filter((folder: ScannedFolderRecord) : boolean => folder.removedOn !== undefined);
      const currentFolderPaths: string[] = currentFolderRecords.map((folder: ScannedFolderRecord): string => folder.path);
      const removedFolderPaths: string[] = removedFolderRecords.map((folder: ScannedFolderRecord): string => folder.path);
      assert.deepEqual(currentFolderPaths, ['src/bridge-protocol', 'src/shared']);
      assert.deepEqual(removedFolderPaths, ['src/client']);
      const everyFolderHasOneStatus: boolean = updatedFolders.every(hasOneScanStatus);
      assert.equal(everyFolderHasOneStatus, true);
    } finally {
      await closeServer(server);
    }
  });
}

function hasOneScanStatus(folder: ScannedFolderRecord): boolean {
  const hasLastScannedTime: boolean = typeof folder.lastScanned === 'string';
  const hasRemovedTime: boolean = typeof folder.removedOn === 'string';
  return hasLastScannedTime !== hasRemovedTime;
}

function closeServer(server: Server): Promise<void> {
  return new Promise<void>(function closeServerExecutor(resolve, reject): void {
    server.close(function closeServerCallback(error?: Error): void {
      // UNTRUST-ALLOW-NULLISH: Node's Server.close callback uses undefined to represent successful closure; this test distinguishes that success sentinel from an Error.
      if (error === undefined) resolve();
      else reject(error);
    });
  });
}
