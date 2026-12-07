import type { RevisionResult } from "../../../dist/class-revision.js";
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { rebuildClassHistory, reviseClass } from '../../../dist/class-revision.js';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';
import { parseStoredClassRevision, parseStoredClassSnapshot } from '../../../dist/class-storage-schema.js';
import type { ClassRevision, ClassUpdate } from '../../../dist/class-revision.js';
import { INITIAL, SCAN, USER } from '../support/class-revision-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';

interface StorageValidationIssue {
  path: (string | number)[];
  code: string;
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
    // UNTRUST-ALLOW-NULLISH: This case creates the class's first revision, so the reducer must receive no previous snapshot and record an initial state.
    const created: RevisionResult = reviseClass(INITIAL, undefined, SCAN, '2026-11-15T09:35:00Z');
    assert.deepEqual(parseStoredClassSnapshot(created.current), created.current);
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
    const storedDelegate = parseStoredClassSnapshot(delegateSnapshot);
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
    const validationReportsLegacyIsPartialField: boolean = details.issues.some((issue) : unknown => issue.code === 'unrecognized_keys' && issue.keys?.includes('isPartial'));
    assert.ok(validationReportsLegacyIsPartialField);
    const validationMessageExcludesSensitiveText: boolean = !entry.message.includes('must not leak');
    assert.ok(validationMessageExcludesSensitiveText);
  });
}
