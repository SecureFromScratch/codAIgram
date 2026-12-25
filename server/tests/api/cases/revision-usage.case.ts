import type { TestCaseMetadata } from "../../test-case-metadata.js";
import type { ClassOrigin, ClassUpdate, RevisionResult } from "../../../dist/class-revision.js";
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';
import { parseStoredClassRevision, parseStoredClassSnapshot } from '../../../dist/class-storage-schema.js';
import type { StoredClassSnapshotT } from '../../../dist/class-storage-schema.js';
import { reviseClass } from '../../../dist/class-revision.js';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import { Filepath } from '@codaigram/shared/file-and-path';
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'records exception usage changes in class snapshots and revisions',
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/15 23:42', text: 'add a test in scanner - classes that are thrown or used with logAndThrow are marked as usage: ex (add a server supported "usage" field to a class\'s details - modify server tests to check it is supported as well,' },
    ],
  },
};

export function registerRevisionUsageCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const origin: ClassOrigin = { kind: 'scan', name: 'scanner', version: 'v1' };
    const initial: ClassUpdate = { name: 'Problem', methods: [], relations: [] };
    const marked: ClassUpdate = {
      name: 'Problem',
      component: '', 
      methods: [], 
      relations: [],  
      usage: 'ex', 
      sourceFile: 'src/problem.ts', 
      modifiedAt: '2026-11-15T09:35:00.000Z' 
    };
    // UNTRUST-ALLOW-NULLISH: This case creates the class's first revision, so the reducer must receive no previous snapshot and record an initial state.
    const first: RevisionResult = reviseClass(initial, undefined, origin, '2026-11-15T00:00:00Z');
    const second: RevisionResult = reviseClass(marked, first.current, origin, '2026-11-15T00:00:01Z');
    const expectedUsageChangeRecord: unknown = [
      { kind: 'usage', before: 'none', after: 'ex' },
      { 
        kind: 'source', 
        before: { sourceFile: '', modifiedAt: '' }, 
        after: { 
          sourceFile: 'src/problem.ts', 
          modifiedAt: '2026-11-15T09:35:00.000Z' 
        } 
      },
    ];
    assert.deepEqual(second.changes, expectedUsageChangeRecord);
    const storedSnapshot: StoredClassSnapshotT = parseStoredClassSnapshot(second.current);
    assert.equal(storedSnapshot.usage, 'ex');
    assert.ok(storedSnapshot.sourceFile instanceof Filepath);
    assert.equal(storedSnapshot.sourceFile.exposeUnchecked(), marked.sourceFile);
    assert.equal(storedSnapshot.modifiedAt?.exposeUnchecked(), marked.modifiedAt);
    const reconstructedUsageRevision: unknown = parseStoredClassRevision({
      origin,
      when: '2026-11-15T00:00:01Z',
      changes: second.changes,
    }).changes;
    assert.deepEqual(reconstructedUsageRevision, second.changes);
    const repository: MemoryClassRepository = new MemoryClassRepository();
    await repository.updateClassSnapshots("mock-project", [initial], origin);
    await repository.updateClassSnapshots("mock-project", [marked], origin);
    const currentClassUsage: string | undefined = (await repository.getDetails("mock-project", ['Problem']))[0]?.usage;
    assert.equal(currentClassUsage, 'ex');
    const currentClassDetails: ClassDetailsT = (await repository.getDetails("mock-project", ['Problem']))[0]!;
    assert.ok(currentClassDetails.sourceFile instanceof Filepath);
    assert.equal(currentClassDetails.sourceFile.exposeUnchecked(), marked.sourceFile);
    const historicalClassUsage: string | undefined = (await repository.getClassHistory("mock-project", ['Problem']))[0]?.usage;
    assert.equal(historicalClassUsage, 'ex');
    await repository.updateClassSnapshots("mock-project", [initial], origin);
    const legacyClassHasUsageField: boolean = 'usage' in (await repository.getDetails("mock-project", ['Problem']))[0]!;
    assert.equal(legacyClassHasUsageField, false);
  });
}
