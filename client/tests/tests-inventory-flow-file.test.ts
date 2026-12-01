import { describe, expect, it } from 'vitest';
import { isTestCaseDetails } from '../src/tests-inventory';

describe('test inventory flow-file metadata', () => {
  it('accepts scanner-generated workspace-relative flow paths and rejects traversal', () => {
    const base = {
      group: 'model',
      name: 'parse',
      description: 'parses a model',
      lastChangedAt: '2026-11-29T00:00:00.000Z',
    };
    expect(isTestCaseDetails({
      ...base,
      flowFile: {
        workspaceFolder: 'codaigram',
        path: 'server/tests/api/cases/parse.case.flow.json',
      },
    })).toBe(true);
    expect(isTestCaseDetails(base)).toBe(true);
    expect(isTestCaseDetails({
      ...base,
      flowFile: {
        workspaceFolder: 'codaigram',
        path: '../outside.case.flow.json',
      },
    })).toBe(false);
  });
});
