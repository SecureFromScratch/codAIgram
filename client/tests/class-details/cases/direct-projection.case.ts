import { expect, test } from 'vitest';
import { classDetailsToDiagramSet, type ClassDetails } from '../../../src/class-projection/index';
import type { TestCaseMetadataT } from '../../test-case-metadata';
import type { Diagram } from '../../../src/model/index';

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'projects scanned class details without reparsing them as DSL',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Ensure externally scanned ClassDetails are projected directly to the graph at startup because scanner method names and structured types need not fit the provisional text DSL.'
  ,
    history: [],
  }
};

const DETAILS: readonly ClassDetails[] = [
  {
    name: 'StandardSchemaV1',
    component: '',
    methods: [{
      name: '~standard',
      overloads: [[{ arg: '+RO', t: 'unknown' }]]
    }],
    relations: [],
  },
  {
    name: 'ValueType',
    component: '',
    methods: [],
    relations: [{
      kind: 'UNK',
      name: 'description',
      target: 'ValueDescription',
      many: true
    }],
  }
];

export function registerDirectProjectionCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const diagram: Diagram | undefined = classDetailsToDiagramSet(DETAILS);
    const expectedDiagram: object = {
      title: 'StandardSchemaV1',
      members: ['  ~standard: unknown'],
      targets: [],
      classes: [{
        title: 'ValueType',
        members: [],
        targets: [{
          kind: 'UNK',
          name: 'description',
          target: 'ValueDescription',
          multiplicity: 'many'
        }]
      }]
    };
    expect(diagram).toEqual(expectedDiagram);
  });
}
