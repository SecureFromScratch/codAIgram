import type { TestCaseMetadata } from '../../test-case-metadata.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Server } from 'node:net';
import { createApp } from '../../../dist/app.js';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';
import { loggedFetch } from '../../../dist/server_utils.js';
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'accepts class update batches containing up to 500 classes',
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/06 00:00', text: 'Allow class update batches to contain up to 500 classes for large scanner inventories.' },
    ],
  },
};

interface ClassBatchResponse {
  readonly updated: number;
}

interface ClassBatchInput {
  readonly name: string;
  readonly component: string;
  readonly methods: never[];
  readonly relations: never[];
}

function createClassBatchInput(_value: unknown, index: number): ClassBatchInput {
  return {
    name: `Class${String(index)}`,
    component: '',
    methods: [],
    relations: [],
  };
}

export function registerClassBatchLimitCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const repository: MemoryClassRepository = new MemoryClassRepository();
    const server: ReturnType<ReturnType<typeof createApp>['listen']> = createApp(repository).listen(0, '127.0.0.1');
    try {
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const address: ReturnType<Server['address']> = server.address();
      assert.ok(address && typeof address !== 'string');
      const classes: ClassBatchInput[] = Array.from({ length: 500 }, createClassBatchInput);
      const response: Response = await loggedFetch(`http://127.0.0.1:${String(address.port)}/api/mock-project/updateClasses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: { kind: 'scan', name: 'yariv', version: 'batch-500' },
          classes,
        }),
      });
      assert.equal(response.status, 200);
      const result: ClassBatchResponse = await response.json() as ClassBatchResponse;
      assert.equal(result.updated, 500);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve()));
    }
  });
}
