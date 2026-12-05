import { expect, test } from 'vitest';
import { ClassWorkspaceModel, type ModelChangeT } from '../../../src/class-model/index';
import { Model } from '../../../src/model-current/index';
import type { ClassDetails } from '@codaigram/shared/class-types';
import type { TestCaseMetadataT } from '../../test-case-metadata';

const CLASS_A: ClassDetails = { name: 'A', component: '', methods: [], relations: [] };
const CLASS_A_UPDATED: ClassDetails = { name: 'A', component: '', usage: 'dto', methods: [], relations: [] };
const CLASS_B: ClassDetails = { name: 'B', component: '', methods: [], relations: [] };

export const TEST_CASE_METADATA: TestCaseMetadataT = {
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
    const changes: ModelChangeT[] = [];
    Model.current.registerForChanges((change: ModelChangeT) => changes.push(change));

    Model.current.updateClasses([CLASS_A_UPDATED, CLASS_B]);
    Model.current.initClasses([CLASS_A_UPDATED]);

    const hasClassAUsageChange: boolean = changes.some((change: ModelChangeT): boolean => change.classId === 'A' && change.attribute === 'usage');
    const hasClassBAddition: boolean = changes.some((change: ModelChangeT): boolean => change.classId === 'B' && change.attribute === 'name');
    const hasClassBRemoval: boolean = changes.some((change: ModelChangeT): boolean => change.classId === 'B' && change.attribute === 'removed');
    expect(hasClassAUsageChange).toBe(true);
    expect(hasClassBAddition).toBe(true);
    expect(hasClassBRemoval).toBe(true);
  });
}
