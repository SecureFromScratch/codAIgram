import { expect, test } from 'vitest';
import { ClassWorkspaceModel, type ModelChange } from '../../../src/class-model/index';
import { Model } from '../../../src/model-current/index';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { TestCaseMetadata } from '../../test-case-metadata';
import { parseClassDetailsFixture } from '../class-details-fixtures';

const CLASS_A: ClassDetailsT = parseClassDetailsFixture({ name: 'A', component: '', methods: [], relations: [] });
const CLASS_A_UPDATED: ClassDetailsT = parseClassDetailsFixture({
  name: 'A',
  component: '',
  usage: 'dto',
  methods: [],
  relations: [],
});
const CLASS_B: ClassDetailsT = parseClassDetailsFixture({ name: 'B', component: '', methods: [], relations: [] });

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'notifies registered change callbacks for updates, additions, and removals',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Add Model.current.registerForChanges and verify callbacks receive class changes.',
    history: [],
  },
};

export function registerModelRegisterForChangesCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    Model.current = new ClassWorkspaceModel();
    Model.current.initClasses([CLASS_A]);
    const changes: ModelChange[] = [];
    Model.current.registerForChanges((change: ModelChange) => changes.push(change));

    Model.current.updateClasses([CLASS_A_UPDATED, CLASS_B]);
    Model.current.initClasses([CLASS_A_UPDATED]);

    const hasClassAUsageChange: boolean = changes.some((change: ModelChange): boolean => change.classId === 'A' && change.attribute === 'usage');
    const hasClassBAddition: boolean = changes.some((change: ModelChange): boolean => change.classId === 'B' && change.attribute === 'name');
    const hasClassBRemoval: boolean = changes.some((change: ModelChange): boolean => change.classId === 'B' && change.attribute === 'removed');
    expect(hasClassAUsageChange).toBe(true);
    expect(hasClassBAddition).toBe(true);
    expect(hasClassBRemoval).toBe(true);
  });
}
