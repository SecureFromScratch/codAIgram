import type { RevisionResult, ClassHistory, HistoryMember } from "../../../dist/class-revision.js";
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rebuildClassHistory, reviseClass } from '../../../dist/class-revision.js';
import { MemoryClassRepository } from '../../../dist/memory-class-repository.js';
import { parseStoredClassRevision, parseStoredClassSnapshot } from '../../../dist/class-storage-schema.js';
import type { ClassRevision, ClassUpdate } from '../../../dist/class-revision.js';
import { INITIAL, SCAN, USER } from '../support/class-revision-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import { onlyForTests } from '@codaigram/shared/class-types';


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "reconstructs renamed and deleted entries while storing each revision origin only once",
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: "2026/11/15 09:35", text: "calling updateClasses is with a SINGLE originatoor type, name, version tag (usually a timestamp).\nall changes in that updated are attributed to them - including the deletion.\nin fact - a good storage structure will hold the current state in one document type and the history in another, where history only has the originators name etc once. this is a bit like git - current version on top and deltas going back" },
    ],
  },
};

export function registerRevisionReconstructionCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    // UNTRUST-ALLOW-NULLISH: This case creates the class's first revision, so the reducer must receive no previous snapshot and record an initial state.
    const created: RevisionResult = reviseClass(INITIAL, undefined, SCAN);
    const edited: ClassUpdate = {
      name: 'Notebook',
      component: '',
      methods: [{
        name: 'search',
        modifies: 'find',
        overloads: [{ args: [{ arg: 'key', t: 'string' }] }]
      }],
      relations: [],
      
    };
    const changed: RevisionResult = reviseClass(edited, created.current, USER);
    const changesAfterReapplyingIdenticalClass: unknown = reviseClass(edited, changed.current, USER).changes;
    const noClassChangesExpected: unknown = [];
    assert.deepEqual(changesAfterReapplyingIdenticalClass, noClassChangesExpected);
    const removed: RevisionResult = reviseClass({ name: 'Notebook', methods: [], relations: [], }, changed.current, USER);
    const revisions: ClassRevision[] = [
      {
        origin: SCAN,
        when: '2026-11-15T09:35:00Z',
        changes: created.changes
      },
      {
        origin: USER,
        when: '2026-11-15T09:36:00Z',
        changes: changed.changes
      },
      {
        origin: USER,
        when: '2026-11-15T09:37:00Z',
        changes: removed.changes
      },
    ];
    const history: ClassHistory = rebuildClassHistory(removed.current, revisions);
    const member: HistoryMember | undefined = history.methods.find((item) : unknown => item.name === 'search');
    assert.equal(member?.status, 'deleted');
    const methodHistoryOriginNames: unknown = member?.history.map((item) : string => item.origin.name);
    const expectedMethodHistoryOriginNames: unknown = ['scanner', 'alice', 'alice'];
    assert.deepEqual(methodHistoryOriginNames, expectedMethodHistoryOriginNames);
    const methodHistoryTimestamps: unknown = member?.history.map((item) : string => item.when);
    const expectedMethodHistoryTimestamps: unknown = ['2026-11-15T09:35:00Z', '2026-11-15T09:36:00Z', '2026-11-15T09:37:00Z'];
    assert.deepEqual(methodHistoryTimestamps, expectedMethodHistoryTimestamps);
    const methodNameAndDeletionHistory: unknown = member?.history.map((item) : string => item.value === 'deleted' ? item.value : item.value.name);
    const expectedMethodNameAndDeletionHistory: unknown = ['find', 'search', 'deleted'];
    assert.deepEqual(methodNameAndDeletionHistory, expectedMethodNameAndDeletionHistory);
    assert.equal(member?.overloads[0]?.status, 'deleted');
    const finalOverloadHistoryEntry: unknown = member?.overloads[0]?.history.at(-1)?.value;
    assert.equal(finalOverloadHistoryEntry, 'deleted');
    assert.equal(history.relations[0]?.status, 'deleted');
    const revisionDeltasExcludeOriginatorNames: unknown = JSON.stringify(revisions[1]?.changes).includes('alice');
    assert.equal(revisionDeltasExcludeOriginatorNames, false);
  });
}
