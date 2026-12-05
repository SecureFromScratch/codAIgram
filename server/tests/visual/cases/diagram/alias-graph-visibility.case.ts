import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import { isClassDetails, parseClassDetails, type ClassDetails, type CompositeTypeT } from '@codaigram/shared/class-types';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { loggedFetch } from '../../../../dist/server_utils.js';
import { visualApiBaseUrl } from '../../test-support.js';
import { logAndThrow } from '../../logging.js';

const OWNER_CLASS: string = 'AliasGraphOwner';
const CLASSES: readonly ClassDetails[] = [
  {
    name: OWNER_CLASS,
    component: '',
    methods: [
      {
        name: 'items',
        overloads: [[{ arg: '+RO', t: 'ArgsListT' }]] },
      {
        name: 'details',
        overloads: [[{ arg: '+RO', t: 'ReadonlyDetailsT' }]] },
      {
        name: 'label',
        overloads: [[{ arg: '+RO', t: 'TextAliasT' }]] },
    ],
    relations: [
      {
        kind: 'UNK',
        name: 'items',
        target: 'ArgsListT',
        many: true },
      {
        kind: 'UNK',
        name: 'details',
        target: 'ReadonlyDetailsT',
        many: false },
      {
        kind: 'UNK',
        name: 'label',
        target: 'TextAliasT',
        many: false },
    ],
  },
  {
    name: 'ArgsListT',
    component: '',
    state: 'alias',
    aliasType: 'FieldType[]',
    methods: [],
    relations: [],
  },
  {
    name: 'ReadonlyDetailsT',
    component: '',
    state: 'alias',
    aliasType: 'Readonly<FieldDetails>',
    methods: [],
    relations: [],
  },
  {
    name: 'TextAliasT',
    component: '',
    state: 'alias',
    aliasType: 'string',
    methods: [],
    relations: [],
  },
  {
    name: 'FieldType',
    component: '',
    methods: [{ name: 'arg', overloads: [[{ arg: '+RO', t: 'string' }]] }],
    relations: [],
  },
  {
    name: 'FieldDetails',
    component: '',
    methods: [{
      name: 'description',
      overloads: [[{ arg: '+RO', t: 'string' }]] }],
    relations: [],
  },
];

const EXCLUDED_TYPE_NAMES: ReadonlySet<string> = new Set<string>([
  'string', 'number', 'boolean', 'bigint', 'symbol', 'undefined', 'null', 'void', 'never', 'unknown', 'any', 'object',
  'integer', 'positive', 'datetime', 'Array', 'ReadonlyArray', 'Promise', 'Map', 'ReadonlyMap', 'Set', 'ReadonlySet',
  'WeakMap', 'WeakSet', 'Record', 'Partial', 'Required', 'Readonly', 'Pick', 'Omit', 'Exclude', 'Extract',
  'NonNullable', 'ReturnType', 'Parameters', 'ConstructorParameters', 'InstanceType', 'ThisType', 'Awaited',
  'Date', 'RegExp', 'Error', 'Function', 'Object', 'String', 'Number', 'Boolean', 'keyof', 'typeof', 'infer',
  'extends', 'readonly', 'new', 'this', 'true', 'false',
]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'hides alias boxes and shows their nonprimitive target types',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/25 00:00', text: 'Add a visual test that examines every alias returned by getClasses: aliases have no classbox, while each aliased nonprimitive type has a graph classbox unless it belongs to the established primitive or standard utility exclusion group.' }],
  },
};

function references(type: CompositeTypeT): string[] {
  if (typeof type === 'string') return Array.from(type.matchAll(/[A-Za-z_$][A-Za-z0-9_$]*/gu), (match: RegExpMatchArray) : string => match[0]).filter((name: string) : unknown => !EXCLUDED_TYPE_NAMES.has(name));
  if (Array.isArray(type)) return [];
  return Array.from(type.values()).flatMap(references);
}

function collectAliasTargets(
  type: CompositeTypeT,
  visited: ReadonlySet<string>,
  aliasesByName: ReadonlyMap<string, ClassDetails>,
  representedTargets: Set<string>,
): void {
  for (const name of references(type)) {
    if (visited.has(name)) continue;
    const nestedAlias: ClassDetails | undefined = aliasesByName.get(name);
    if (nestedAlias?.aliasType !== undefined) {
      const nextVisited: Set<string> = new Set<string>(visited);
      nextVisited.add(name);
      collectAliasTargets(nestedAlias.aliasType, nextVisited, aliasesByName, representedTargets);
      continue;
    }
    representedTargets.add(name);
  }
}

export function registerAliasGraphVisibilityCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASSES);
    await page.reload();

    const response: Response = await loggedFetch(`${visualApiBaseUrl()}/api/mock-project/getClasses`);
    assert.equal(response.status, 200);
    const classesResponsePayload: unknown = await response.json();
    if (typeof classesResponsePayload !== 'object' || classesResponsePayload === null || !('classes' in classesResponsePayload)) throw new Error('getClasses should return its class inventory.');
    const classDetailsPayload: unknown = classesResponsePayload.classes;
    if (!Array.isArray(classDetailsPayload)) throw new Error('getClasses should return its class inventory.');
    if (!classDetailsPayload.every(isClassDetails)) throw new Error('getClasses should return valid class details.');
    const inventory: ClassDetails[] = classDetailsPayload.map((item: unknown) : ClassDetails => parseClassDetails(item, logAndThrow));
    const aliases: ClassDetails[] = inventory.filter((item: ClassDetails) : unknown => item.state === 'alias' || item.state === 'union');
    const inventoryIncludesAliasOrUnionClass: unknown = aliases.length > 0;
    assert.ok(inventoryIncludesAliasOrUnionClass, 'The test inventory should include aliases.');

    for (const alias of aliases) {
      const aliasClassBoxCount: unknown = await page.locator(`[data-class-name="${alias.name}"]`).count();
      const aliasOwnClassBoxFailureMessage: string = `${alias.name} must not have its own classbox.`;
      assert.equal(aliasClassBoxCount, 0, aliasOwnClassBoxFailureMessage);
    }

    const aliasesByName: Map<string, ClassDetails> = new Map(aliases.map((alias: ClassDetails) : [string, ClassDetails] => [alias.name, alias]));
    const representedTargets: Set<string> = new Set<string>();
    for (const alias of aliases) {
      if (alias.aliasType !== undefined) collectAliasTargets(alias.aliasType, new Set<string>([alias.name]), aliasesByName, representedTargets);
    }

    for (const targetName of representedTargets) {
      const targetBox: Locator = page.locator(`[data-class-name="${targetName}"]`);
      const aliasTargetClassBoxCount: unknown = await targetBox.count();
      const aliasTargetClassBoxFailureMessage: string = `${targetName}, referenced by an alias, should have a graph classbox.`;
      assert.equal(aliasTargetClassBoxCount, 1, aliasTargetClassBoxFailureMessage);
    }
  });
}
