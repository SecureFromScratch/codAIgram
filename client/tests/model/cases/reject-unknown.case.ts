import { expect, test } from 'vitest';
import { parseDiagram } from '../../../src/model/index';
import type { TestCaseMetadataT } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'rejects unknown declarations and malformed parameters',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Report invalid method syntax but allow typed generic parameter types in the diagram DSL.'
  ,
    history: [],
  }
};

export function registerRejectUnknownCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const malformedMethod: ReturnType<typeof parseDiagram> = parseDiagram('Diagram\n  calculate(value)');
    const missingArgumentType: ReturnType<typeof parseDiagram> = parseDiagram('Diagram\n  calculate(value:)');
    const unknownDeclaration: ReturnType<typeof parseDiagram> = parseDiagram('Diagram\n  arbitrary text');
    const genericArgumentType: ReturnType<typeof parseDiagram> = parseDiagram('Diagram\n  f(value: Map<string, number>)');
    const expectedInvalidResult: object = { ok: false };
    const expectedValidResult: object = { ok: true };
    expect(malformedMethod).toMatchObject(expectedInvalidResult);
    expect(missingArgumentType).toMatchObject(expectedInvalidResult);
    expect(unknownDeclaration).toMatchObject(expectedInvalidResult);
    expect(genericArgumentType).toMatchObject(expectedValidResult);
  });
}
