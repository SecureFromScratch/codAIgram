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
  title: "rejects renaming an overload onto an existing signature",
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: "2026/11/15 09:35", text: "calling updateClasses is with a SINGLE originatoor type, name, version tag (usually a timestamp).\nall changes in that updated are attributed to them - including the deletion.\nin fact - a good storage structure will hold the current state in one document type and the history in another, where history only has the originators name etc once. this is a bit like git - current version on top and deltas going back" },
    ],
  },
};

export function registerRevisionOverloadCollisionCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const initial: ClassUpdate = {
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
    // UNTRUST-ALLOW-NULLISH: This case creates the class's first revision, so the reducer must receive no previous snapshot and record an initial state.
    const current: RevisionResult = reviseClass(initial, undefined, SCAN);
    const conflicting: ClassUpdate = {
      name: 'Notebook',
      component: '',
      methods: [{
        name: 'find',
        overloads: [{
          args: [{ arg: 'index', t: 'number' }],
          modifies: 'key: string'
        }],
      }],
      relations: [],
      
    };
    const reviseConflictingOverload = (): unknown => reviseClass(conflicting, current.current, USER);
    const collisionMessage: RegExp = /already exists/;
    assert.throws(reviseConflictingOverload, collisionMessage);
  });
}
