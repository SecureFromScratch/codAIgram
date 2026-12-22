import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from 'node:assert/strict';
import type { Server } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../../../dist/app.js';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';
import type { ClassDetailsT } from '../../../dist/memory-repository.js';
import { loggedFetch } from '../../../dist/server_utils.js';
import { classDetailsToUpdate } from '../../firestore/firestore_case_support.js';
import { classDetailsFromJson } from '../support/class-history-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'returns only component names belonging to the requested project',
  testType: 'webapi',
  prompt: { availability: 'available', history: [] },
};

const FEATURE: ClassDetailsT = classDetailsFromJson({
  name: 'FeatureClass',
  component: 'feature',
  methods: [],
  relations: [],
});

const CORE: ClassDetailsT = classDetailsFromJson({
  name: 'CoreClass',
  component: '',
  methods: [],
  relations: [],
});

const ARCHIVE: ClassDetailsT = classDetailsFromJson({
  name: 'ArchiveClass',
  component: 'archive',
  methods: [],
  relations: [],
});

const LEGACY: ClassDetailsT = classDetailsFromJson({
  name: 'LegacyClass',
  component: '',
  methods: [],
  relations: [],
});

export function registerGetComponentsCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const repository: MemoryClassRepository = new MemoryClassRepository();
    await repository.updateClassSnapshots('mock-project', [classDetailsToUpdate(FEATURE), classDetailsToUpdate(CORE)], { kind: 'user', name: 'test', version: 'v1' });
    await repository.updateClassSnapshots('another-project', [classDetailsToUpdate(ARCHIVE), classDetailsToUpdate(LEGACY)], { kind: 'user', name: 'test', version: 'v1' });
    const server: ReturnType<ReturnType<typeof createApp>['listen']> = createApp(repository).listen(0, '127.0.0.1');
    try {
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const address: ReturnType<Server['address']> = server.address();
      // UNTRUST-ALLOW-UNLOGGED-THROW: This test precondition fails before the request exists; node:test records the thrown error and stack in the case result, so application logging would misclassify test setup as an app event.
      if (!address || typeof address === 'string') throw new Error('Expected the server to listen on a TCP port.');
      const mockProjectResponse: Response = await loggedFetch(`http://127.0.0.1:${String(address.port)}/api/mock-project/getComponents`);
      assert.equal(mockProjectResponse.status, 200);
      const mockProjectComponents: readonly string[] = await mockProjectResponse.json() as readonly string[];
      assert.deepEqual(mockProjectComponents, ['', 'feature']);
      const anotherProjectResponse: Response = await loggedFetch(`http://127.0.0.1:${String(address.port)}/api/another-project/getComponents`);
      assert.equal(anotherProjectResponse.status, 200);
      const anotherProjectComponents: readonly string[] = await anotherProjectResponse.json() as readonly string[];
      assert.deepEqual(anotherProjectComponents, ['', 'archive']);
    } finally {
      await closeServer(server);
    }
  });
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
