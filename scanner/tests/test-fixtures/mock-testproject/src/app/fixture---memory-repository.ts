import type { ClassDetails } from '@codaigram/shared/class-types';

export interface ClassRepository {
  getDetails(names: readonly string[]): Promise<ClassDetails[]>;
}

export interface TestDetails {
  readonly group: string;
  readonly name: string;
  readonly description: string;
  readonly prompt: string;
}

export interface TestInventoryRepository {
  getTests(): Promise<TestDetails[]>;
}
