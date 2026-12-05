import { expect, test } from 'vitest';
import { formatMember } from '../../../src/signatures/index';
import type { TestCaseMetadataT } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'keeps empty methods and unrecognized members intact',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Display method names in class boxes while preserving non-method DSL lines without changing their text.'
  ,
    history: [
      { when: '2026/11/16 12:30', text: 'adjust the test to expect x: ✏️Map<string, number>' },
    ],
  }
};

export function registerEmptyMembersCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const emptyMethod: ReturnType<typeof formatMember> = formatMember('recalcLayout()');
    const expectedEmptyMethod: object = {
      text: 'recalcLayout()',
      tooltip: 'recalcLayout()',
      parameters: [],
    };
    expect(emptyMethod).toEqual(expectedEmptyMethod);
    const ownsRelation: ReturnType<typeof formatMember> = formatMember('OWNS classes: Class[]');
    const expectedOwnsRelation: object = {
      text: 'OWNS classes: Class[]',
      tooltip: 'OWNS classes: Class[]',
    };
    expect(ownsRelation).toEqual(expectedOwnsRelation);
    const regularMethod: ReturnType<typeof formatMember> = formatMember('foo(x: Map<string, number>)');
    const expectedRegularMethod: object = {
      text: 'foo()',
      tooltip: 'foo(x)\n-x: ✏️Map<string, number>',
      parameters: [{ name: 'x', type: '✏️Map<string, number>' }],
    };
    expect(regularMethod).toEqual(expectedRegularMethod);
  });
}
