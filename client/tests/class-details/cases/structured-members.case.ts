import { expect, test } from 'vitest';
import { classDetailsToText, type ClassDetailsT } from '../../../src/class-projection/index';
import type { TestCaseMetadata } from '../../test-case-metadata';
import { onlyForTests } from '@codaigram/shared/class-types';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'converts structured methods, public fields, and accessors to DSL lines',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Represent method arguments and member kinds as FieldType values, including their composable types, and render fields without parentheses.'
  ,
    history: [],
  }
};

const DETAILS: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
  name: 'Task',
  component: '',
  methods: [
    {
      name: 'assign',
      overloads: [
        {
          args: [
            { arg: 'assignee', t: 'User' },
            { arg: 'urgent', t: 'boolean' },
          ],
        },
      ],
    },
    {
      name: 'identifier',
      overloads: [{ args: [{ arg: '+RO', t: 'TaskId' }] }]
    },
    {
      name: 'status',
      overloads: [{ args: [{ arg: '+RW', t: 'Status' }] }],
    },
    {
      name: 'count',
      overloads: [{ args: [{ arg: '+PROP', t: 'number' }] }]
    }
  ],
  relations: [],
});

export function registerStructuredMembersCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const text: string = classDetailsToText(DETAILS);
    expect(text).toBe('Task\n  assign(assignee: User, urgent: boolean)\n  identifier: TaskId\n  status: Status\n  count: number');
    expect(text).not.toContain('identifier(');
    expect(text).not.toContain('status(');
    expect(text).not.toContain('count(');
  });
}
