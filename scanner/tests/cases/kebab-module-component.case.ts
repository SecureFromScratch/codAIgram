import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { createApp } from '../../../server/dist/app.js';
import { MemoryClassRepository } from '../../../server/dist/memory-class-repository.js';

export const TEST_CASE_METADATA = {
  title: 'uses kebab-case source module names as class components',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/06 00:00', text: 'Fix scanner failures when a source module folder uses kebab-case, such as app-storage.' },
    ],
  },
};

interface ScannedClass {
  readonly name: string;
  readonly component: string;
}

export function registerKebabModuleComponentCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const directory: string = mkdtempSync(path.join(os.tmpdir(), 'codaigram-kebab-module-'));
    const sourceDirectory: string = path.join(directory, 'src');
    const moduleDirectory: string = path.join(sourceDirectory, 'app-storage');
    const tsxModuleDirectory: string = path.join(sourceDirectory, 'app');
    mkdirSync(moduleDirectory, { recursive: true });
    mkdirSync(tsxModuleDirectory, { recursive: true });
    writeFileSync(path.join(moduleDirectory, 'index.ts'), "export interface StorageRecord { name: string; }\n", 'utf8');
    writeFileSync(path.join(moduleDirectory, 'storage-record.ts'), "export interface StorageRecordDetails { name: string; }\n", 'utf8');
    writeFileSync(path.join(tsxModuleDirectory, 'index.tsx'), "export interface AppDetails { name: string; }\n", 'utf8');
    const server: ReturnType<ReturnType<typeof createApp>['listen']> = createApp(new MemoryClassRepository()).listen(0, '127.0.0.1');
    try {
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const address: ReturnType<Server['address']> = server.address();
      assert.ok(address && typeof address !== 'string');
      const base: string = `http://127.0.0.1:${String(address.port)}`;
      await promisify(execFile)(process.execPath, [path.resolve('scanner/dist/index.js'), 'kebab-module', sourceDirectory, '--types', 'class', '--server-url', base]);
      const response: Response = await fetch(`${base}/api/kebab-module/classesDetails`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classNames: ['app', 'appStorage', 'AppDetails', 'StorageRecord', 'StorageRecordDetails'] }),
      });
      assert.equal(response.status, 200);
      const classes: ScannedClass[] = await response.json() as ScannedClass[];
      assert.deepEqual(classes.map((item: ScannedClass) => [item.name, item.component]), [
        ['app', ''],
        ['appStorage', ''],
        ['AppDetails', 'app'],
        ['StorageRecord', 'app-storage'],
        ['StorageRecordDetails', 'app-storage'],
      ]);
      const appComponentResponse: Response = await fetch(`${base}/api/kebab-module/getClasses?component=app`);
      assert.equal(appComponentResponse.status, 200);
      const appComponentInventory: { readonly classes: readonly ScannedClass[] } = await appComponentResponse.json() as { readonly classes: readonly ScannedClass[] };
      assert.deepEqual(appComponentInventory.classes.map((item: ScannedClass) => item.name), ['AppDetails']);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve()));
      rmSync(directory, { recursive: true, force: true });
    }
  });
}
