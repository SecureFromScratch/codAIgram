import { expect, test } from 'vitest';
import { INITIAL_TEXT, parseDiagram } from '../../../src/model/index';
import type { TestCaseMetadataT } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'models the initial class, members, and one-to-many relationship',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Create the initial ClassDiagram model with methods and an OWNS one-to-many relation to Class.'
  ,
    history: [],
  }
};

export function registerInitialDiagramCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const result: ReturnType<typeof parseDiagram> = parseDiagram(INITIAL_TEXT);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.diagram.title).toBe('ClassDiagram');
      expect(result.diagram.members).toHaveLength(4);
      const expectedTargets: object = [{
        kind: 'OWNS',
        name: 'classes',
        target: 'Class',
        multiplicity: 'many'
      }];
      expect(result.diagram.targets).toEqual(expectedTargets);
    }
  });
}
