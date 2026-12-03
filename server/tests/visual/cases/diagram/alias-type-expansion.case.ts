import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetails } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';

const OWNER_CLASS: string = 'AliasOwner';
const ALIAS_NAME: string = 'ArgsListT';
const CLASSES: readonly ClassDetails[] = [
  {
    name: OWNER_CLASS,
    methods: [
      {
        name: 'overrides',
        overloads: [[{ arg: '+RO', t: ALIAS_NAME }]],
      },
    ],
    relations: [],
  },
  {
    name: ALIAS_NAME,
    state: 'alias',
    aliasType: 'FieldType[]',
    methods: [],
    relations: [],
  },
];

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows an alias type and its expanded type below a member field',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/25 00:00', text: 'Add a visual test: when a member field uses a type alias, show the real type on the next indented line, wrapped in parentheses and prefixed by the mask emoji.' }],
  },
};

export function registerAliasTypeExpansionCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASSES);
    await page.reload();

    const box: Locator = page.locator(`[data-class-name="${OWNER_CLASS}"]`);
    await box.waitFor();
    const body: Locator = box.locator('text[joint-selector="bodyText"]');
    const renderedText: string = await body.textContent() ?? '';
        const assertionValue1: unknown = /overrides:\s*ArgsListT/u;
assert.match(renderedText, assertionValue1);
        const assertionValue2: unknown = /\(🎭FieldType\[\]\)/u;
assert.match(renderedText, assertionValue2);

    const linePositions: { text: string; y: number; x: number }[] = await body.locator('tspan').evaluateAll((spans: SVGElement[]) => spans.map((span: SVGElement) : { text: string; y: number; x: number; } => {
      const bounds: DOMRect = span.getBoundingClientRect();
      return { text: span.textContent ?? '', y: bounds.y, x: bounds.x };
    }));
    const aliasLine: { text: string; y: number; x: number } | undefined = linePositions.find((line) : unknown => line.text.includes('overrides:') && line.text.includes('ArgsListT'));
    const expandedLine: { text: string; y: number; x: number } | undefined = linePositions.find((line) : unknown => line.text.includes('🎭FieldType[]'));
    assert.ok(aliasLine, 'The aliased field should be visible in its classbox.');
    assert.ok(expandedLine, 'The expanded type should be visible on a separate line.');
        const assertionValue3: unknown = expandedLine.y > aliasLine.y;
const assertionValue4: unknown = `The expanded type should appear below the alias field: ${JSON.stringify(linePositions)}.`;
assert.ok(assertionValue3, assertionValue4);
        const assertionValue5: unknown = /^\s{9}\(/u;
assert.match(expandedLine.text, assertionValue5, 'The expanded type should be indented relative to the alias field.');
        const assertionValue6: unknown = /\(🎭FieldType\[\]\)$/u;
assert.match(expandedLine.text, assertionValue6, 'The expanded type should be parenthesized.');
  });
}
