import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetails } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';

const UNION_NAME: string = 'FieldUnionT';
const CLASSES: readonly ClassDetails[] = [
  {
    name: UNION_NAME,
    state: 'union',
    aliasType: 'string | ArgsListT | Widget',
    methods: [],
    relations: [],
  },
  {
    name: 'ArgsListT',
    state: 'alias',
    aliasType: 'FieldType[]',
    methods: [],
    relations: [],
  },
  {
    name: 'Widget',
    methods: [{ name: 'name', overloads: [[{ arg: '+RO', t: 'string' }]] }],
    relations: [],
  },
  {
    name: 'FieldType',
    methods: [{ name: 'arg', overloads: [[{ arg: '+RO', t: 'string' }]] }],
    relations: [],
  },
];

function findUnionRow(rows: readonly { text: string; y: number }[], fragment: string): { text: string; y: number } {
  const row: { text: string; y: number } | undefined = rows.find((item) : unknown => item.text.includes(fragment));
    const assertionValue1: unknown = `Expected a union panel row containing ${fragment}.`;
assert.ok(row, assertionValue1);
  return row;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'renders union members as separated panels and expands aliased members',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/11/25 00:00', text: 'Add a visual test for union classboxes: show the shuffle emoji before the union name, display each alternative in its own members panel separated by a line, and show an alias member’s real type beneath it in parentheses with the mask emoji. A union has at least two panels.' }],
  },
};

export function registerUnionTypePanelsCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASSES);
    await page.reload();

    const unionBox: Locator = page.locator(`[data-class-name="${UNION_NAME}"]`);
    await unionBox.waitFor();
    const header: Locator = unionBox.locator('text[joint-selector="headerText"]');
        const assertionValue2: unknown = await header.textContent() ?? '';
const assertionValue3: unknown = /^\u{1F500}FieldUnionT$/u;
assert.match(assertionValue2, assertionValue3);

    const body: Locator = unionBox.locator('text[joint-selector="bodyText"]');
    const rows: { text: string; y: number }[] = await body.locator('tspan').evaluateAll((spans: SVGElement[]): { text: string; y: number }[] => spans.map((span: SVGElement) : { text: string; y: number; } => ({
      text: span.textContent ?? '',
      y: span.getBoundingClientRect().y,
    })));
    const firstPanel: { text: string; y: number } = findUnionRow(rows, 'string');
    const aliasPanel: { text: string; y: number } = findUnionRow(rows, 'ArgsListT');
    const expandedAlias: { text: string; y: number } = findUnionRow(rows, 'FieldType[]');
    const thirdPanel: { text: string; y: number } = findUnionRow(rows, 'Widget');
    const separatorRows: { text: string; y: number }[] = rows.filter((row) : unknown => row.text.includes('\u2500'));

        const assertionValue4: unknown = aliasPanel.y > firstPanel.y;
assert.ok(assertionValue4, 'The second union member should appear below the first.');
        const assertionValue5: unknown = expandedAlias.y > aliasPanel.y;
assert.ok(assertionValue5, 'An aliased union member should show its expanded type on the following line.');
        const assertionValue6: unknown = /\(\u{1F3AD}FieldType\[\]\)/u;
assert.match(expandedAlias.text, assertionValue6);
        const assertionValue7: unknown = thirdPanel.y > expandedAlias.y;
assert.ok(assertionValue7, 'The third union member should follow the alias expansion.');
    assert.equal(separatorRows.length, 2, 'Three union members should have a separator between each adjacent pair.');
        const assertionValue8: unknown = separatorRows[0]!.y > firstPanel.y && separatorRows[0]!.y < aliasPanel.y;
assert.ok(assertionValue8, 'The first separator should divide the first and second member panels.');
        const assertionValue9: unknown = separatorRows[1]!.y > expandedAlias.y && separatorRows[1]!.y < thirdPanel.y;
assert.ok(assertionValue9, 'The second separator should divide the second and third member panels.');
  });
}
