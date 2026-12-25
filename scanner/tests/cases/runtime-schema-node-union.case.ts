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
  title: 'models each union option as an empty-named readonly or mutable field overload',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026-12-24', text: 'A union type alias is represented by an empty-named member with one +RET overload per union option, rather than by one opaque aliasType expression.' },
    ],
  },
};

const RUNTIME_SCHEMA_NODE_SOURCE = [
  'type AugmentationConfiguration =',
  '  | { readonly targets: readonly string[]; readonly fields: Readonly<Record<string, VvEntryT>> }',
  '  | readonly { readonly targets: readonly string[]; readonly fields: Readonly<Record<string, VvEntryT>> }[];',
  '',
  'export type RuntimeSchemaNode =',
  '  | { readonly kind: "object"; readonly shape: Record<string, VvEntryT> }',
  '  | { readonly kind: "augmented"; readonly inner: RuntimeSchemaInfo; readonly fields: Readonly<Record<string, VvEntryT>> }',
  '  | { readonly kind: "enum"; readonly values: readonly unknown[] }',
  '  | { readonly kind: "factory"; readonly factory: object }',
  '  | { readonly kind: "exposed"; readonly inner: VvSchema<unknown, any, any> }',
  '  | { readonly kind: "array"; readonly item: VvEntryT; readonly bounds: ArrayBoundsT; readonly policy: DuplicatePolicyT<unknown>; readonly selectorIdentity?: symbol | ((value: unknown) => unknown) }',
  '  | { readonly kind: "map"; readonly key: VvFactoryT | string; readonly value: VvEntryT; readonly bounds: RecordMapBounds }',
  '  | { readonly kind: "union"; readonly members: readonly VvEntryT[] }',
  '  | { readonly kind: "optional" | "nullable" | "default"; readonly inner: VvSchema<unknown, any, any>; readonly defaultValue?: unknown }',
  '  | { readonly kind: "refine"; readonly inner: VvSchema<unknown, any, any>; readonly predicate: (value: unknown) => boolean; readonly message: string; readonly proofIdentity: symbol | object }',
  '  | { readonly kind: "lazy"; readonly get: () => VvSchema<unknown, any, any> }',
  '  | { readonly kind: "leaf" };',
  '',
].join('\n');

const EXPECTED_OVERLOADS = [
  { kind: '"object"', shape: 'Record<string, VvEntryT>' },
  { kind: '"augmented"', inner: 'RuntimeSchemaInfo', fields: 'Readonly<Record<string, VvEntryT>>' },
  { kind: '"enum"', values: 'readonly unknown[]' },
  { kind: '"factory"', factory: 'object' },
  { kind: '"exposed"', inner: 'VvSchema<unknown, any, any>' },
  { kind: '"array"', item: 'VvEntryT', bounds: 'ArrayBoundsT', policy: 'DuplicatePolicyT<unknown>', selectorIdentity: 'symbol | ((value: unknown) => unknown)' },
  { kind: '"map"', key: 'VvFactoryT | string', value: 'VvEntryT', bounds: 'RecordMapBounds' },
  { kind: '"union"', members: 'readonly VvEntryT[]' },
  { kind: ['optional', 'nullable', 'default'], inner: 'VvSchema<unknown, any, any>', defaultValue: 'unknown' },
  { kind: '"refine"', inner: 'VvSchema<unknown, any, any>', predicate: '(value: unknown) => boolean', message: 'string', proofIdentity: 'symbol | object' },
  { kind: '"lazy"', get: '() => VvSchema<unknown, any, any>' },
  { kind: '"leaf"' },
];

export function registerRuntimeSchemaNodeUnionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const directory: string = mkdtempSync(path.join(os.tmpdir(), 'codaigram-runtime-schema-union-'));
    const sourceDirectory: string = path.join(directory, 'src');
    mkdirSync(sourceDirectory);
    writeFileSync(path.join(sourceDirectory, 'runtime-schema-node.ts'), RUNTIME_SCHEMA_NODE_SOURCE, 'utf8');
    const server: ReturnType<ReturnType<typeof createApp>['listen']> = createApp(new MemoryClassRepository()).listen(0, '127.0.0.1');
    try {
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const address: ReturnType<Server['address']> = server.address();
      assert.ok(address && typeof address !== 'string');
      const base: string = `http://127.0.0.1:${String(address.port)}`;
      const scannerOutput: string = (await promisify(execFile)(process.execPath, [path.resolve('scanner/dist/index.js'), 'runtime-schema-node', sourceDirectory, '--types', 'class', '--server-url', base])).stdout;
      assert.doesNotMatch(scannerOutput, /CALLABLE \(\)/);
      assert.match(scannerOutput, /TYPE_ALIAS AugmentationConfiguration\s+STATE union\s+UNION OPTION \+RO: \{ targets: readonly string\[\], fields: Readonly<Record<string, VvEntryT>> \}\s+UNION OPTION \+RO: readonly \{ readonly targets: readonly string\[\]; readonly fields: Readonly<Record<string, VvEntryT>>; \}\[\]/);
      const response: Response = await fetch(`${base}/api/runtime-schema-node/classesDetails`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classNames: ['RuntimeSchemaNode'] }),
      });
      assert.equal(response.status, 200);
      const responseJson: unknown = await response.json();
      const details: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse(responseJson);
      const runtimeSchemaNode: ClassDetailsT | undefined = details.find((item: ClassDetailsT) => item.name.exposeUnchecked() === 'RuntimeSchemaNode');
      assert.ok(runtimeSchemaNode);
      assert.equal(runtimeSchemaNode.state, 'union');
      assert.equal(runtimeSchemaNode.aliasType, undefined);
      assert.equal(runtimeSchemaNode.methods.length, 1);
      assert.equal(runtimeSchemaNode.methods[0]?.name, '');
      assert.ok(runtimeSchemaNode.methods[0]?.overloads.every((overload) => overload.args[0]?.arg === '+RO'));
      const actualReturnTypes: unknown = JSON.parse(JSON.stringify(runtimeSchemaNode.methods[0]?.overloads.map((overload) => overload.args[0]?.t)));
      assert.deepEqual(actualReturnTypes, EXPECTED_OVERLOADS);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve()));
      rmSync(directory, { recursive: true, force: true });
    }
  });
}
