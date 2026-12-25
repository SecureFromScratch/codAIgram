import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { ClassDefinitionLocationT } from '@codaigram/shared/file-and-path';
import type { TestCaseMetadata } from '../../test-case-metadata';
import { parseClassDetailsFixture } from '../class-details-fixtures';

const CLASS_WITH_SOURCE: ClassDetailsT = parseClassDetailsFixture({
  name: 'A',
  component: '',
  sourceFile: 'a.ts',
  methods: [],
  relations: [],
});

const CLASS_WITHOUT_SOURCE: ClassDetailsT = parseClassDetailsFixture({ name: 'A', component: '', methods: [], relations: [] });

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'uses editor as the definition location when a source file is omitted',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Ensure a class without a source file receives the editor definition location.',
    history: [],
  },
};

export function registerModelOptionalAttributeCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const model: Model = new Model();
    model.current.initClasses([CLASS_WITH_SOURCE]);

    model.current.updateClasses([CLASS_WITHOUT_SOURCE]);

    const storedClass: ClassDetailsT | undefined = model.current.current.get('A');
    const sourceFile: ClassDefinitionLocationT | undefined = storedClass?.sourceFile;
    expect(sourceFile).toBe('editor');
    const classChanges: ReadonlyMap<keyof ClassDetailsT, readonly unknown[]> | undefined = model.current.changes.get('A');
    const hasSourceFileHistory: boolean = classChanges?.has('sourceFile') ?? false;
    expect(hasSourceFileHistory).toBe(true);
  });
}
