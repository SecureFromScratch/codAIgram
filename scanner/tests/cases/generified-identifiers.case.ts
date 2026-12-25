import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:net';
import path from 'node:path';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { createApp } from '../../../server/dist/app.js';
import { MemoryClassRepository } from '../../../server/dist/memory-class-repository.js';
import { GenerifiedCodingIdentifier, vv_GenerifiedCodingIdentifier, type ClassDetailsT } from '@codaigram/shared/class-types';

test('GenerifiedCodingIdentifier accepts plain and generic type names', () => {
  const acceptedValues: readonly string[] = [
    'Widget',
    'Box<T>',
    'Map<Key, Value>',
    'Map<Key, List<Value>>',
  ];
  for (const value of acceptedValues) {
    const parsed: ReturnType<typeof GenerifiedCodingIdentifier.tryParse> = GenerifiedCodingIdentifier.tryParse(value);
    assert.ok(parsed.isOk(), `Expected ${value} to be a valid generified coding identifier.`);
    if (parsed.isOk()) assert.equal(parsed.value.exposeUnchecked(), value);
  }
});

test('GenerifiedCodingIdentifier accepts a generic parameter constrained with extends', () => {
  const value: string = 'Factory<T extends Value>';
  const parsed: ReturnType<typeof GenerifiedCodingIdentifier.tryParse> = GenerifiedCodingIdentifier.tryParse(value);
  assert.ok(parsed.isOk(), `Expected ${value} to be a valid generified coding identifier.`);
  if (parsed.isOk()) assert.equal(parsed.value.exposeUnchecked(), value);
});

test('GenerifiedCodingIdentifier accepts the generic base emitted for VvObjectSchema', () => {
  const value: string = 'VvSchema<Output, Input, { readonly objectShape: Shape }>';
  const parsed: ReturnType<typeof GenerifiedCodingIdentifier.tryParse> = GenerifiedCodingIdentifier.tryParse(value);
  assert.ok(parsed.isOk(), `Expected ${value} to be a valid generified coding identifier.`);
  if (parsed.isOk()) assert.equal(parsed.value.exposeUnchecked(), value);
});

test('GenerifiedCodingIdentifier rejects malformed generic type names', () => {
  const rejectedValues: readonly string[] = [
    '',
    '<T>',
    'Box<>',
    'Box<T',
    'Box<T>>',
    'Map<Key,,Value>',
    'Map<Key,>',
    'Factory<T extends>',
    'Box<{ readonly objectShape Shape }>',
    'Box<{ objectShape: Shape }',
    'T, P',
    'Bla extends Kaboom',
    'Bla extends Kaboom<T>',
    '{x}',
    'Type{x}',
    'SomeType<{x>',
  ];
  for (const value of rejectedValues) {
    const parsed: ReturnType<typeof GenerifiedCodingIdentifier.tryParse> = GenerifiedCodingIdentifier.tryParse(value);
    assert.ok(parsed.isErr(), `Expected ${value} to be rejected as a generified coding identifier.`);
  }
});

test('the VV schema preserves a parsed GenerifiedCodingIdentifier', () => {
  const parsed: GenerifiedCodingIdentifier = vv_GenerifiedCodingIdentifier.parse('Map<Key, Value>');
  assert.ok(parsed instanceof GenerifiedCodingIdentifier);
  assert.equal(parsed.exposeUnchecked(), 'Map<Key, Value>');
});

export function registerGenerifiedIdentifiersCase(): void {
  test('scans generic type names and extended generic bases', async () => {
    const directory: string = mkdtempSync(path.join(process.cwd(), '.scanner-generified-scan-'));
    const sourceDirectory: string = path.join(directory, 'src');
    mkdirSync(sourceDirectory);
    writeFileSync(path.join(sourceDirectory, 'generic-types.ts'), [
      'export interface GenericBase<T> {}',
      'export class GenericClass<T> extends GenericBase<T> {}',
      'export interface GenericInterface<T> extends GenericBase<T> {}',
      'export type GenericAlias<T> = GenericBase<T>;',
    ].join('\n'), 'utf8');
    const repository: MemoryClassRepository = new MemoryClassRepository();
    const server: ReturnType<ReturnType<typeof createApp>['listen']> = createApp(repository).listen(0, '127.0.0.1');
    try {
      await new Promise<void>((resolve): void => server.once('listening', resolve));
      const address: ReturnType<Server['address']> = server.address();
      assert.ok(address && typeof address !== 'string');
      const base: string = `http://127.0.0.1:${String(address.port)}`;
      await promisify(execFile)(process.execPath, [path.resolve('scanner/dist/index.js'), 'generified', sourceDirectory, '--types', 'class', '--server-url', base]);
      const details: ClassDetailsT[] = await repository.getDetails('generified', ['GenericBase<T>', 'GenericClass<T>', 'GenericInterface<T>', 'GenericAlias<T>']);
      const actualDeclarations: { name: string; extends: string | undefined }[] = details.map((item: ClassDetailsT): { name: string; extends: string | undefined } => ({
        name: item.name.exposeUnchecked(),
        extends: item.extends?.exposeUnchecked(),
      })).sort((left, right) => left.name.localeCompare(right.name));
      assert.deepEqual(actualDeclarations, [
        { name: 'GenericAlias<T>', extends: undefined },
        { name: 'GenericBase<T>', extends: undefined },
        { name: 'GenericClass<T>', extends: 'GenericBase<T>' },
        { name: 'GenericInterface<T>', extends: 'GenericBase<T>' },
      ]);
    } finally {
      await new Promise<void>((resolve, reject): void => server.close((error?: Error): void => error ? reject(error) : resolve()));
      rmSync(directory, { recursive: true, force: true });
    }
  });
}
