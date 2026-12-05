import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JsonMap } from '@codaigram/shared/json-map';
import type { CompositeTypeT } from '@codaigram/shared/class-types';
import { reviseClass } from '../../../dist/class-revision.js';
import type { ClassUpdate, RevisionResult } from '../../../dist/class-revision.js';
import { createInitialRevision, SCAN, USER } from '../support/class-revision-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'ignores composite field key order when detecting unchanged overloads',
  testType: 'webapi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/15 09:35', text: 'if i update the same class twice with exact same data - i get back exact same data.' },
    ],
  },
};

export function registerRevisionCompositeIdempotenceCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const firstType: JsonMap<string, CompositeTypeT> = new JsonMap<string, CompositeTypeT>([['first', 'string'], ['second', 'number']]);
    const reorderedType: JsonMap<string, CompositeTypeT> = new JsonMap<string, CompositeTypeT>([['second', 'number'], ['first', 'string']]);
    const first: ClassUpdate = {
      name: 'Notebook',
      component: '',
      methods: [{ 
        name: 'settings', 
        overloads: [{ args: [{ arg: '+RO', t: firstType }] }] 
      }],
      relations: [],
      
    };
    const second: ClassUpdate = {
      name: 'Notebook',
      component: '',
      methods: [{ 
        name: 'settings', 
        overloads: [{ args: [{ arg: '+RO', t: reorderedType }] }] 
      }],
      relations: [],
      
    };
    const created: RevisionResult = createInitialRevision(first, SCAN);
    const repeated: RevisionResult = reviseClass(second, created.current, USER);
    const expectedChangesForUnmodifiedRepeat: RevisionResult['changes'] = [];
    assert.deepEqual(repeated.changes, expectedChangesForUnmodifiedRepeat);
    assert.deepEqual(repeated.current, created.current);
    const repeatedClassSnapshotJson: string = JSON.stringify(repeated.current);
    const originalClassSnapshotJson: string = JSON.stringify(created.current);
    assert.equal(repeatedClassSnapshotJson, originalClassSnapshotJson);
  });
}
