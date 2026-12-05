import { expect, test } from 'vitest';
import { parseDiagram } from '../../../src/model/index';
import type { TestCaseMetadataT } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'parses OWNS, REF, and UNK class connections',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Support OWNS, REF, and UNK relationship keywords with single and many arities, unnamed references, and incomplete targets.'
  ,
    history: [
      { when: "2026/11/15 09:35", text: "in server api test - expand classesDetails/updateClasses test to test for the following connection type between classes:\nOWNS\nREF\nUNK\nalso expand these tests to code editor in classes editing page. and the supported dsl." },
    ],
  }
};

export function registerOwnershipCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const ownsSingleResult: ReturnType<typeof parseDiagram> = parseDiagram('Diagram\nOWNS item: Item');
    const expectedOwnsSingle: object = {
      ok: true,
      diagram: {
        targets: [{
          kind: 'OWNS',
          name: 'item',
          target: 'Item',
          multiplicity: 'one'
        }]
      }
    };
    expect(ownsSingleResult).toMatchObject(expectedOwnsSingle);
    const ownsManyResult: ReturnType<typeof parseDiagram> = parseDiagram('Diagram\nOWNS Item[]');
    const expectedOwnsMany: object = {
      ok: true,
      diagram: {
        targets: [{
          kind: 'OWNS',
          name: '',
          target: 'Item',
          multiplicity: 'many'
        }]
      }
    };
    expect(ownsManyResult).toMatchObject(expectedOwnsMany);
    const referenceResult: ReturnType<typeof parseDiagram> = parseDiagram('Diagram\nREF reference: Referenced');
    const expectedReference: object = {
      ok: true,
      diagram: {
        targets: [{
          kind: 'REF',
          name: 'reference',
          target: 'Referenced',
          multiplicity: 'one'
        }]
      }
    };
    expect(referenceResult).toMatchObject(expectedReference);
    const unknownManyResult: ReturnType<typeof parseDiagram> = parseDiagram('Diagram\nUNK unknown: Unknown[]');
    const expectedUnknownMany: object = {
      ok: true,
      diagram: {
        targets: [{
          kind: 'UNK',
          name: 'unknown',
          target: 'Unknown',
          multiplicity: 'many'
        }]
      }
    };
    expect(unknownManyResult).toMatchObject(expectedUnknownMany);
    const incompleteOwnsResult: ReturnType<typeof parseDiagram> = parseDiagram('Diagram\nOWNS item:');
    const expectedIncompleteOwns: object = {
      ok: false,
      diagram: {
        targets: [{
          kind: 'OWNS',
          name: 'item',
          target: '?',
          multiplicity: 'one'
        }]
      }
    };
    expect(incompleteOwnsResult).toMatchObject(expectedIncompleteOwns);
    const unnamedReferenceResult: ReturnType<typeof parseDiagram> = parseDiagram('Diagram\nitem: Item[]');
    const expectedUnnamedReference: object = {
      ok: false,
      partialRetention: 'retain',
      diagram: { targets: [] }
    };
    expect(unnamedReferenceResult).toMatchObject(expectedUnnamedReference);
  });
}
