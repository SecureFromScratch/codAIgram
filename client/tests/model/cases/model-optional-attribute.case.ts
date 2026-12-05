import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { ClassDetails } from '@codaigram/shared/class-types';
import type { TestCaseMetadataT } from '../../test-case-metadata';

const CLASS_WITH_SOURCE: ClassDetails = {
  name: 'A',
  component: '',
  sourceFile: 'a.ts',
  methods: [],
  relations: [],
};

const CLASS_WITHOUT_SOURCE: ClassDetails = { name: 'A', component: '', methods: [], relations: [] };

export const TEST_CASE_METADATA: TestCaseMetadataT = {
  title: 'clears optional attribute history when it returns to the baseline',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Ensure omitting an optional class attribute is detected and its reverted history is cleared.',
    history: [],
  },
};

export function registerModelOptionalAttributeCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const model: Model = new Model();
    model.current.initClasses([CLASS_WITH_SOURCE]);

    model.current.updateClasses([CLASS_WITHOUT_SOURCE]);

    const storedClass: ClassDetails | undefined = model.current.current.get('A');
    const sourceFile: string | undefined = storedClass?.sourceFile;
    expect(sourceFile).toBeUndefined();
    const classChanges: ReadonlyMap<keyof ClassDetails, readonly unknown[]> | undefined = model.current.changes.get('A');
    const hasSourceFileHistory: boolean = classChanges?.has('sourceFile') ?? false;
    expect(hasSourceFileHistory).toBe(false);
  });
}
