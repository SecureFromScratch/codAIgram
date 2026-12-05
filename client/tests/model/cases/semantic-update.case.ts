import { expect, test } from 'vitest';
import { parseDiagram } from '../../../src/model/index';
import type { TestCaseMetadataT } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'updates semantic data when the text changes',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Make the graph representation update dynamically when diagram text changes.'
  ,
    history: [],
  }
};

export function registerSemanticUpdateCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const parsedDiagram: ReturnType<typeof parseDiagram> = parseDiagram('Package\n  ship()\nOWNS items: Item[]');
    const expectedDiagram: object = {
      ok: true,
      diagram: {
        title: 'Package',
        members: ['ship()'],
        targets: [{
          kind: 'OWNS',
          name: 'items',
          target: 'Item',
          multiplicity: 'many'
        }]
      }
    };
    expect(parsedDiagram).toEqual(expectedDiagram);
  });
}
