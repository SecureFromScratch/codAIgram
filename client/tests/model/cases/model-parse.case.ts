import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { TestCaseMetadata } from '../../test-case-metadata';
import { onlyForTests, type ClassDetailsT } from '@codaigram/shared/class-types';

type ModelParseFunctionT = typeof Model.parse;
type ModelParseResultT = ReturnType<ModelParseFunctionT>;

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'parses class descriptions and returns parse errors for invalid text',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/18 00:00', text: 'Test that Model.parse converts a valid class description to ClassDetails and returns an error for invalid text.' }],
  },
};

export function registerModelParseCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const parsedClass: ModelParseResultT = Model.parse('Thing\n  run(value: string)');
    const expectedClass: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
      name: 'Thing',
      component: '',
      methods: [{
        name: 'run',
        overloads: [{ args: [{ arg: 'value', t: 'string' }] }],
      }],
      relations: [],
    });
    expect(parsedClass).toEqual(expectedClass);
    expect(Model.parse('not a valid class')).toBeInstanceOf(Error);
  });
}

