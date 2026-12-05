import { expect, test } from 'vitest';
import { parseDiagram } from '../../../src/model/index';
import type { TestCaseMetadataT } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'rejects incomplete relationships and headings',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Show syntax errors for a missing class name and for an incomplete OWNS type.'
  ,
    history: [],
  }
};

export function registerRejectIncompleteCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const emptyDiagram: ReturnType<typeof parseDiagram> = parseDiagram('');
    const incompleteRelationship: ReturnType<typeof parseDiagram> = parseDiagram('Thing\nOWNS items:');
    const expectedFailure: object = { ok: false };
    expect(emptyDiagram).toMatchObject(expectedFailure);
    expect(incompleteRelationship).toMatchObject(expectedFailure);
  });
}
