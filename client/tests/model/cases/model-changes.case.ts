import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import { Filepath } from '@codaigram/shared/file-and-path';
import { parseClassDetailsFixture } from '../class-details-fixtures';
import type { TestCaseMetadata } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'tracks attribute changes and clears history when values return to their original state',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/18 00:00', text: 'Verify model attribute history records a change and is removed when the value returns to its initial value.' }],
  },
};

const CLASS_A: ClassDetailsT = parseClassDetailsFixture({
  name: 'A',
  component: '',
  sourceFile: 'initial.ts',
  methods: [{ name: 'run', overloads: [{ args: [] }] }],
  relations: [],
});

export function registerModelChangesCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const model: Model = new Model();
    model.current.initClasses([CLASS_A]);
    model.current.updateClasses([parseClassDetailsFixture({
      name: 'A',
      component: '',
      sourceFile: 'a.ts',
      methods: [{ name: 'run', overloads: [{ args: [] }] }],
      relations: [],
    })]);
    const classChanges: ReadonlyMap<keyof ClassDetailsT, readonly unknown[]> | undefined = model.current.changes.get('A');
    const sourceFileHistory: readonly unknown[] | undefined = classChanges?.get('sourceFile');
    const expectedSourceFileHistory: readonly Filepath[] = [new Filepath('initial.ts'), new Filepath('a.ts')];
    expect(sourceFileHistory).toEqual(expectedSourceFileHistory);
    model.current.updateClasses([CLASS_A]);
    const remainingClassChanges: ReadonlyMap<keyof ClassDetailsT, readonly unknown[]> | undefined = model.current.changes.get('A');
    const hasSourceFileHistory: boolean = remainingClassChanges?.has('sourceFile') ?? false;
    expect(hasSourceFileHistory).toBe(false);
  });
}

