import { expect, test } from 'vitest';
import { isTestCaseDetails } from '../src/tests-inventory/index';
import type { TestCaseMetadata } from './test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'accepts scanner-generated workspace-relative flow paths and rejects traversal',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/03 00:00', text: 'Validate workspace-relative scanner flow paths and reject traversal paths in client test inventory data.' },
    ],
  },
};

interface BaseTestCaseDetails {
  readonly group: string;
  readonly name: string;
  readonly description: string;
  readonly lastChangedAt: string;
}

const BASE_CASE_DETAILS: BaseTestCaseDetails = {
  group: 'model',
  name: 'parse',
  description: 'parses a model',
  lastChangedAt: '2026-11-29T00:00:00.000Z',
};

export function registerTestsInventoryFlowFileCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const workspaceRelativeFlowDetails: object = {
      ...BASE_CASE_DETAILS,
      flowFile: {
        workspaceFolder: 'codaigram',
        path: 'server/tests/api/cases/parse.case.flow.json',
      },
    };
    const validWorkspaceRelativeFlow: boolean = isTestCaseDetails(workspaceRelativeFlowDetails);
    expect(validWorkspaceRelativeFlow).toBe(true);
    const validDetailsWithoutFlowFile: boolean = isTestCaseDetails(BASE_CASE_DETAILS);
    expect(validDetailsWithoutFlowFile).toBe(true);
    const traversalFlowDetails: object = {
      ...BASE_CASE_DETAILS,
      flowFile: {
        workspaceFolder: 'codaigram',
        path: '../outside.case.flow.json',
      },
    };
    const traversalFlowIsValid: boolean = isTestCaseDetails(traversalFlowDetails);
    expect(traversalFlowIsValid).toBe(false);
  });
}
