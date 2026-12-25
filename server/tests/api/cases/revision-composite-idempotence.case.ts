import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JsonMap } from '@untrust/vv/zod';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import type { Result } from 'neverthrow';
import type { ValidationError } from '@untrust/vv/zod';
import type { CompositeTypeT } from '@codaigram/shared/class-types';
import { reviseClass } from '../../../dist/class-revision.js';
import type { ClassChangeT, ClassUpdate, RevisionResult } from '../../../dist/class-revision.js';
import { createInitialRevision, SCAN, USER } from '../support/class-revision-support.js';
import type { TestCaseMetadata } from '../../test-case-metadata.js';
import { onlyForTests } from '@codaigram/shared/class-types';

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

function namedTuple(entries: readonly (readonly [string, CompositeTypeT])[]): JsonMap<CodingIdentifier, CompositeTypeT> {
  const result: JsonMap<CodingIdentifier, CompositeTypeT> = new JsonMap<CodingIdentifier, CompositeTypeT>();
  for (const [name, value] of entries) {
    const parsed: Result<CodingIdentifier, ValidationError> = CodingIdentifier.tryParse(name);
    assert.ok(parsed.isOk());
    if (parsed.isOk()) result.set(parsed.value, value);
  }
  return result;
}

export function registerRevisionCompositeIdempotenceCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const firstType: JsonMap<CodingIdentifier, CompositeTypeT> = namedTuple([['first', 'string'], ['second', 'number']]);
    const reorderedType: JsonMap<CodingIdentifier, CompositeTypeT> = namedTuple([['second', 'number'], ['first', 'string']]);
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
    const expectedChangesForUnmodifiedRepeat: ClassChangeT[] = [];
    assert.deepEqual(repeated.changes, expectedChangesForUnmodifiedRepeat);
    assert.deepEqual(repeated.current, created.current);
    const repeatedClassSnapshotJson: string = JSON.stringify(repeated.current);
    const originalClassSnapshotJson: string = JSON.stringify(created.current);
    assert.equal(repeatedClassSnapshotJson, originalClassSnapshotJson);
  });
}
