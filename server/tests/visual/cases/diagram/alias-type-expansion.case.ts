import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const FULL_FIELD_ALIAS_TYPE_PATTERN: RegExp = /overrides:\s*ArgsListT/u;
const FIELD_ALIAS_EXPANSION_PATTERN: RegExp = /\(🎭FieldType\[\]\)/u;

const OWNER_CLASS: string = 'AliasOwner';
const ALIAS_NAME: string = 'ArgsListT';
const CONNECTED_CLASS: string = 'AliasExpansionAnchor';
const CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: OWNER_CLASS,
    component: '',
    methods: [
      {
        name: 'overrides',
        overloads: [{ args: [{ arg: '+RO', t: ALIAS_NAME }] }],
      },
    ],
    relations: [{ 
      kind: 'REF', 
      name: '', 
      target: CONNECTED_CLASS, 
      many: false }],
  },
  {
    name: ALIAS_NAME,
    component: '',
    state: 'alias',
    aliasType: 'FieldType[]',
    methods: [],
    relations: [],
  },
  {
    name: CONNECTED_CLASS,
    component: '',
    state: 'partial',
    methods: [],
    relations: [],
  },
]);

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows an alias type and its expanded type below a member field',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/25 00:00', text: 'Add a visual test: when a member field uses a type alias, show the real type on the next indented line, wrapped in parentheses and prefixed by the mask emoji.' },
      { when: '2026/12/08 00:00', text: 'Also verify that hovering the member field shows its full name and alias type, followed by the expanded type.' },
    ],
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
    const aliasMemberDeclarationPattern: RegExp = /overrides:\s*ArgsListT/u;
    assert.match(renderedText, aliasMemberDeclarationPattern);
    const expandedAliasTypePattern: RegExp = /\(🎭FieldType\[\]\)/u;
    assert.match(renderedText, expandedAliasTypePattern);

    const linePositions: { text: string; y: number; x: number }[] = await body.locator('tspan').evaluateAll((spans: SVGElement[]) => spans.map((span: SVGElement) : { text: string; y: number; x: number; } => {
      const bounds: DOMRect = span.getBoundingClientRect();
      return { text: span.textContent ?? '', y: bounds.y, x: bounds.x };
    }));
    const aliasLine: { text: string; y: number; x: number } | undefined = linePositions.find((line) : unknown => line.text.includes('overrides:') && line.text.includes('ArgsListT'));
    const expandedLine: { text: string; y: number; x: number } | undefined = linePositions.find((line) : unknown => line.text.includes('🎭FieldType[]'));
    assert.ok(aliasLine, 'The aliased field should be visible in its classbox.');
    assert.ok(expandedLine, 'The expanded type should be visible on a separate line.');
    const expandedTypeIsBelowAliasMember: boolean = expandedLine.y > aliasLine.y;
    const expandedTypePositionMessage: string = `The expanded type should appear below the alias field: ${JSON.stringify(linePositions)}.`;
    assert.ok(expandedTypeIsBelowAliasMember, expandedTypePositionMessage);
    const expandedTypeIndentPattern: RegExp = /^\s{1,3}\(/u;
    assert.match(expandedLine.text, expandedTypeIndentPattern, 'The expanded type should be indented relative to the alias field.');
    const expandedTypeParenthesesPattern: RegExp = /\(🎭FieldType\[\]\)$/u;
    assert.match(expandedLine.text, expandedTypeParenthesesPattern, 'The expanded type should be parenthesized.');

    const aliasMemberRow: Locator = box.locator('[data-method-tooltip*="overrides:"]');
    await aliasMemberRow.hover();
    const memberTooltip: Locator = page.getByRole('tooltip');
    await memberTooltip.waitFor();
    const memberTooltipText: string = await memberTooltip.textContent() ?? '';
    assert.match(memberTooltipText, FULL_FIELD_ALIAS_TYPE_PATTERN, 'Hovering the field should show its full field name and alias type.');
    assert.match(memberTooltipText, FIELD_ALIAS_EXPANSION_PATTERN, 'The field tooltip should include the alias expansion too.');
  });
}
