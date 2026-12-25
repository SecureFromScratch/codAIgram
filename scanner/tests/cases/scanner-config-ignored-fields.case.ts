import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { onlyForTests, type ClassDetailsT } from '@codaigram/shared/class-types';
import { createApp } from '../../../server/dist/app.js';
import { MemoryClassRepository } from '../../../server/dist/memory-class-repository.js';

export const TEST_CASE_METADATA = {
  title: 'ignores configured type fields when scanning declarations',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026-12-24', text: 'Scanner config ignoredTypeFields entries are excluded from scanned type members.' },
    ],
  },
};

export function registerScannerConfigIgnoredFieldsCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const directory: string = mkdtempSync(path.join(os.tmpdir(), 'codaigram-scanner-config-'));
    const sourceDirectory: string = path.join(directory, 'src');
    mkdirSync(sourceDirectory);
    writeFileSync(path.join(sourceDirectory, 'schema.ts'), [
      'export interface StandardSchemaLike {',
      '  readonly "~standard": { readonly validate: (value: unknown) => unknown; };',
      '  readonly value: string;',
      '}',
      '',
    ].join('\n'), 'utf8');
    const server: ReturnType<ReturnType<typeof createApp>['listen']> = createApp(new MemoryClassRepository()).listen(0, '127.0.0.1');
    try {
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const address: ReturnType<Server['address']> = server.address();
      assert.ok(address && typeof address !== 'string');
      const base: string = `http://127.0.0.1:${String(address.port)}`;
      await promisify(execFile)(process.execPath, [path.resolve('scanner/dist/index.js'), 'scanner-config', sourceDirectory, '--types', 'class', '--server-url', base]);
      const response: Response = await fetch(`${base}/api/scanner-config/classesDetails`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classNames: ['StandardSchemaLike'] }),
      });
      assert.equal(response.status, 200);
      const responseJson: unknown = await response.json();
      const details: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse(responseJson);
      assert.equal(details.length, 1);
      const member: ClassDetailsT['methods'][number] | undefined = details[0]?.methods[0];
      assert.ok(member);
      assert.equal(member.name.exposeUnchecked(), 'value');
      assert.equal(member.overloads[0]?.args[0]?.arg, '+RO');
      assert.equal(member.overloads[0]?.args[0]?.t.exposeUnchecked(), 'string');
      assert.equal(details[0]?.methods.length, 1);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve()));
      rmSync(directory, { recursive: true, force: true });
    }
  });
}
