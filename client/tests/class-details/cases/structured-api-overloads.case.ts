import { expect, test } from 'vitest';
import { parseClassDetails, type ClassDetailsT } from '@codaigram/shared/class-types';
import { classDetailsToText } from '../../../src/class-projection/index';
import { logAndThrow } from '../../../src/client_utils/index';
import type { TestCaseMetadata } from '../../test-case-metadata';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'projects provenance-bearing API overload objects into the editor',
  testType: 'internalApi',
  prompt: {
    availability: 'available',
    old: 'Keep the editor compatible with structured class overloads and provenance.',
    history: [
      { when: '2026/11/15 09:35', text: 'getClassesHistory returns structures similar to getClasses, but includes the history of each "method", relationship, overload (note that this means an overload is no longer simply an array - it has to become an interface/structure)' },
    ],
  },
};

interface ApiArgument {
  readonly arg: string;
  readonly t: string;
}
interface ApiOrigin {
  readonly kind: string;
  readonly name: string;
  readonly version: string;
}
interface ApiOverload {
  readonly args: readonly ApiArgument[];
  readonly origin: ApiOrigin;
}
interface ApiOverloadInput {
  readonly args: readonly ApiArgument[];
}
interface ApiMemberInput {
  readonly name: string;
  readonly overloads: readonly ApiOverloadInput[];
}
interface ApiMember {
  readonly name: string;
  readonly origin: ApiOrigin;
  readonly overloads: readonly ApiOverload[];
}
interface ApiClass {
  readonly name: string;
  readonly component: string;
  readonly methods: readonly ApiMember[];
  readonly relations: readonly unknown[];
}

function apiOverloadInput(overload: ApiOverload): ApiOverloadInput {
  return { args: overload.args };
}

function apiMemberInput(member: ApiMember): ApiMemberInput {
  return {
    name: member.name,
    overloads: member.overloads.map(apiOverloadInput),
  };
}

export function registerStructuredApiOverloadsCase(): void {
  test(TEST_CASE_METADATA.title, () => {
    const actor: { kind: string; name: string; version: string } = { kind: 'scan', name: 'scanner', version: 'v1' };
    const response: ApiClass = {
      name: 'Notebook',
      component: '',
      methods: [
        {
          name: 'find',
          origin: actor,
          overloads: [{ args: [{ arg: 'key', t: 'string' }], origin: actor }],
        },
      ],
      relations: [],
      
    };
    const detailsInput: unknown = {
      name: response.name,
      component: response.component,
      methods: response.methods.map(apiMemberInput),
      relations: response.relations,
    };
    const details: ClassDetailsT = parseClassDetails(detailsInput, logAndThrow);
    expect(classDetailsToText(details)).toBe('Notebook\n  find(key: string)');
  });
}
