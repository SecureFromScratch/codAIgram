import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { Result } from 'neverthrow';
import { logAndThrow } from '../../../src/client_utils/index';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import type { TestCaseMetadata } from '../../test-case-metadata';

const CLASS_TEXTS: readonly string[] = [
  'Root\n  add(value: string)\nOWNS children: Child[]',
  'Child\n  name: string',
];

function parseClassDescription(text: string): ClassDetailsT {
  const parsed: ClassDetailsT | Error = Model.parse(text);
  if (parsed instanceof Error) logAndThrow(parsed);
  return parsed;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'parses each valid editor class block and updates them together',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Check that valid multi-class DSL text is parsed into ClassDetails and applied to the current model.',
    history: [],
  },
};

export function registerModelParseBlocksUpdateCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const model: Model = new Model();
    const parsedClasses: ClassDetailsT[] = CLASS_TEXTS.map(parseClassDescription);

    model.current.updateClasses(parsedClasses);

    const currentClassNames: string[] = Array.from(model.current.current.keys());
    const expectedClassNames: readonly string[] = ['Root', 'Child'];
    expect(currentClassNames).toEqual(expectedClassNames);
    const root: Result<ClassDetailsT, Error> = model.current.tryGetModel('Root');
    const child: Result<ClassDetailsT, Error> = model.current.tryGetModel('Child');
    expect(root.isOk()).toBe(true);
    expect(child.isOk()).toBe(true);
    const rootRelationTarget: CodingIdentifier | 'missing' = root.isOk() ? root.value.relations[0]!.target : 'missing';
    const childMethodName: CodingIdentifier | '' | 'missing' = child.isOk() ? child.value.methods[0]!.name : 'missing';
    const expectedRootTarget: CodingIdentifier = new CodingIdentifier('Child');
    const expectedChildMethodName: CodingIdentifier = new CodingIdentifier('name');
    expect(rootRelationTarget).toEqual(expectedRootTarget);
    expect(childMethodName).toEqual(expectedChildMethodName);
  });
}
