import type { RevisionResult } from "../../../dist/class-revision.js";
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { rebuildClassHistory, reviseClass } from '../../../dist/class-revision.js';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';
import { parseStoredClassRevision, parseStoredClassSnapshot, reduceStoredClassSnapshot } from '../../../dist/class-storage-schema.js';
import { Filepath, IsoDateTime, OverloadSignature, vv_SourcePath, vv_SourcePathOrEmpty } from '../../../dist/class-storage-values.js';
import type { ClassRevision, ClassUpdate, CurrentClass } from '../../../dist/class-revision.js';
import { INITIAL, SCAN, USER } from '../support/class-revision-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import type { Result } from 'neverthrow';
import { ValidationError } from '@untrust/vv/zod';

interface StorageValidationIssue {
  path: (string | number)[];
  code: string;
  message: string;
  keys?: string[];
}

interface StorageValidationDetails {
  documentId: string;
  issues: StorageValidationIssue[];
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "rejects malformed persisted snapshots and revisions instead of exposing their fields",
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: "2026/11/15 09:35", text: "calling updateClasses is with a SINGLE originatoor type, name, version tag (usually a timestamp).\nall changes in that updated are attributed to them - including the deletion.\nin fact - a good storage structure will hold the current state in one document type and the history in another, where history only has the originators name etc once. this is a bit like git - current version on top and deltas going back" },
      { when: "2026/11/16 09:35", text: "fix that discarded logging info issue - change the logging to log all validation info available" },
    ],
  },
};

export function registerRevisionStorageValidationCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const validIsoDateTimeMillisecondSamples: readonly [string, number][] = [
      ['2026-01-31T23:59:58Z', 0],
      ['2026-01-31T23:59:58.000Z', 0],
      ['2026-01-31T23:59:58.001Z', 1],
      ['2026-01-31T23:59:58.999Z', 999],
      ['2026-01-31T23:59:58.1Z', 100],
      ['2026-01-31T23:59:58.123456789Z', 123],
    ];
    for (const [timestampText, expectedMilliseconds] of validIsoDateTimeMillisecondSamples) {
      const parsedTimestamp: Result<IsoDateTime, ValidationError> = IsoDateTime.tryParse(timestampText);
      assert.ok(parsedTimestamp.isOk(), 'Valid UTC timestamps with fractional seconds should parse.');
      if (parsedTimestamp.isOk()) {
        const preservedTimestampText: string = parsedTimestamp.value.exposeUnchecked();
        const actualMilliseconds: number = new Date(preservedTimestampText).getUTCMilliseconds();
        assert.equal(actualMilliseconds, expectedMilliseconds, 'The millisecond component should match the timestamp fraction.');
        assert.equal(preservedTimestampText, timestampText, 'Parsing should preserve the timestamp fraction without rounding or truncation.');
      }
    }
    const invalidIsoDateTimeSamples: readonly string[] = [
      '2026-02-30T23:59:58.001Z',
      '2026-01-31T23:59:60.001Z',
      '2026-01-31T23:59:58.1234567890Z',
    ];
    for (const invalidTimestampText of invalidIsoDateTimeSamples) {
      const invalidTimestampResult: Result<IsoDateTime, ValidationError> = IsoDateTime.tryParse(invalidTimestampText);
      assert.equal(invalidTimestampResult.isOk(), false, 'Invalid calendar, clock, or fractional precision should be rejected.');
    }
    assert.ok(Filepath.tryParse('src/app.ts').isOk());
    assert.ok(Filepath.tryParse('C:\\src\\app.ts').isOk());
    assert.ok(Filepath.tryParse('/workspace/app.ts').isOk());
    const parsedSourcePath: unknown = vv_SourcePath.parse('src\\app.ts');
    assert.ok(parsedSourcePath instanceof Filepath);
    const parsedEmptySourcePath: unknown = vv_SourcePathOrEmpty.parse('');
    assert.equal(parsedEmptySourcePath, '');
    assert.ok(OverloadSignature.tryParse('key: string').isOk());
    assert.equal(OverloadSignature.tryParse('key: string\nresult: number').isOk(), false);
    // UNTRUST-ALLOW-NULLISH: This case creates the class's first revision, so the reducer must receive no previous snapshot and record an initial state.
    const created: RevisionResult = reviseClass(INITIAL, undefined, SCAN, '2026-11-15T09:35:00Z');
    const reducedCreatedSnapshot: CurrentClass = reduceStoredClassSnapshot(parseStoredClassSnapshot(created.current));
    const expectedCreatedSnapshot: CurrentClass = {
      name: created.current.name,
      component: created.current.component,
      methods: created.current.methods,
      relations: created.current.relations,
      sourceFile: 'editor',
    };
    assert.deepEqual(reducedCreatedSnapshot, expectedCreatedSnapshot);
    const delegateOrigin: { kind: string; name: string; version: string } = { kind: 'scan', name: 'yariv', version: 'scan-1' };
    const delegateSnapshot: unknown = {
      name: 'BridgeSocketFactoryT',
      component: 'vscode-bridge',
      state: 'delegate',
      methods: [{
        name: '',
        overloads: [{
          args: [{ arg: '+RET', t: 'BridgeSocket' }, { arg: 'url', t: 'string' }],
          origin: delegateOrigin,
          changedAt: '2026-12-06T00:00:00.000Z',
        }],
        origin: delegateOrigin,
        changedAt: '2026-12-06T00:00:00.000Z',
      }],
      relations: [],
    };
    const storedDelegate: CurrentClass = reduceStoredClassSnapshot(parseStoredClassSnapshot(delegateSnapshot));
    assert.equal(storedDelegate.state, 'delegate');
    assert.equal(storedDelegate.methods[0]?.name, '');
    const unnamedMemberOnOrdinaryClass: unknown = {
      name: 'OrdinaryClass',
      component: '',
      methods: [{ name: '', overloads: [] }],
      relations: [],
    };
    const parseUnnamedOrdinaryMember = (): unknown => parseStoredClassSnapshot(unnamedMemberOnOrdinaryClass);
    assert.throws(parseUnnamedOrdinaryMember);
    const snapshotWithUnexpectedField: unknown = {
      name: 'Notebook',
      component: '',
      methods: [],
      relations: [],
      unexpectedSecret: 'must not leak',
    };
    const revisionWithInvalidOrigin: unknown = {
      origin: { kind: 'unknown', name: 'scanner', version: 'v1' },
      when: '2026-11-15T09:35:00Z',
      changes: [],
    };
    const snapshotWithLegacyState: unknown = {
      name: 'Notebook',
      component: '',
      methods: [],
      relations: [],
      isPartial: 'not-a-boolean',
      unexpectedSecret: 'must not leak',
    };
    const parseUnexpectedSnapshot = (): unknown => parseStoredClassSnapshot(snapshotWithUnexpectedField);
    const invalidSnapshotMessage: RegExp = /invalid/;
    assert.throws(parseUnexpectedSnapshot, invalidSnapshotMessage);
    const parseInvalidRevision = (): unknown => parseStoredClassRevision(revisionWithInvalidOrigin);
    const invalidRevisionMessage: RegExp = /invalid/;
    assert.throws(parseInvalidRevision, invalidRevisionMessage);
    const parseLegacySnapshot = (): unknown => parseStoredClassSnapshot(snapshotWithLegacyState, 'logging-validation-test');
    assert.throws(parseLegacySnapshot);
    const lines: string[] = readFileSync(path.resolve('logs/server.log'), 'utf8').trim().split('\n');
    const entries: { message?: string }[] = [];
    for (const line of lines) {
      if (!line.startsWith('{')) continue;
      entries.push(JSON.parse(line) as { message?: string });
    }
    const entry: { message?: string } | undefined = entries.reverse().find((item: { message?: string }) : unknown => item.message?.includes('logging-validation-test'));
    assert.ok(entry?.message);
    const details: StorageValidationDetails = JSON.parse(entry.message.slice('Storage validation failed: '.length));
    assert.equal(details.documentId, 'logging-validation-test');
    const validationReportsLegacyIsPartialField: boolean = details.issues.some((issue) : unknown => issue.message.includes('isPartial'));
    assert.ok(validationReportsLegacyIsPartialField);
    const validationMessageExcludesSensitiveText: boolean = !entry.message.includes('must not leak');
    assert.ok(validationMessageExcludesSensitiveText);
  });
}
