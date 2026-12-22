import type { RevisionResult } from "../../../dist/class-revision.js";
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
  title: "records omitted items as deltas while retaining unchanged overload origins",
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: "2026/11/15 09:35", text: "calling updateClasses is with a SINGLE originatoor type, name, version tag (usually a timestamp).\nall changes in that updated are attributed to them - including the deletion.\nin fact - a good storage structure will hold the current state in one document type and the history in another, where history only has the originators name etc once. this is a bit like git - current version on top and deltas going back" },
    ],
  },
};

export function registerRevisionDeletionsCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    // UNTRUST-ALLOW-NULLISH: This case creates the class's first revision, so the reducer must receive no previous snapshot and record an initial state.
    const created: RevisionResult = reviseClass(INITIAL, undefined, SCAN);
    const updated: ClassUpdate = {
      name: 'Notebook',
      component: '',
      methods: [{
        name: 'find',
        overloads: [
            { args: [{ arg: 'key', t: 'string' }] },
            { args: [{ arg: 'index', t: 'number' }] },
          ],
      }],
      relations: [],
      
    };
    const revised: RevisionResult = reviseClass(updated, created.current, USER);
    assert.equal(revised.current.methods[0]?.origin.name, 'alice');
    assert.equal(revised.current.methods[0]?.overloads[0]?.origin.name, 'scanner');
    assert.equal(revised.current.methods[0]?.overloads[1]?.origin.name, 'alice');
    const relationDeletionIsRecorded: boolean = revised.changes.some((change) : unknown => change.kind === 'relation' && change.after === 'absent');
    assert.ok(relationDeletionIsRecorded);
    const revisionChangesContainScannerOrigin: boolean = JSON.stringify(revised.changes).includes('scanner');
    assert.equal(revisionChangesContainScannerOrigin, false);
  });
}
