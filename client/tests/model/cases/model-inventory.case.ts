import { expect, test } from 'vitest';
import { Model } from '../../../src/model-current/index';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { TestCaseMetadata } from '../../test-case-metadata';
import { parseClassDetailsFixture } from '../class-details-fixtures';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'initializes inventory and notifies subscribers when a class is removed',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/18 00:00', text: 'Test that the model initializes and replaces its class inventory and emits a removal notification.' }],
  },
};

const CLASS_A: ClassDetailsT = parseClassDetailsFixture({
  name: 'A',
  component: '',
  methods: [{ name: 'run', overloads: [{ args: [] }] }],
  relations: [],
});

export function registerModelInventoryCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const model: Model = new Model();
    const events: string[] = [];
    model.current.subscribe([], (change) => events.push(`${change.classId}:${change.attribute}`));
    model.current.initClasses([CLASS_A]);
    model.current.initClasses([]);
    expect(model.current.current.size).toBe(0);
    expect(events).toContain('A:removed');
  });
}

