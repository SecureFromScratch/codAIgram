import { onlyForTests, type ClassDetailsT } from '@codaigram/shared/class-types';

export function parseClassDetailsFixture(value: unknown): ClassDetailsT {
  return onlyForTests.vv_ClassDetails.parse(value);
}

export function parseClassDetailsFixtures(value: unknown): readonly ClassDetailsT[] {
  return onlyForTests.vv_ClassDetailsList.parse(value);
}
