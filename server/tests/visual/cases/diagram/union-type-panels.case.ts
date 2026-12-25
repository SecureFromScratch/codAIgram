import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const UNION_NAME: string = 'FieldUnionT';
const CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: UNION_NAME,
    component: '',
    state: 'union',
    aliasType: 'string | ArgsListT | Widget',
    methods: [],
    relations: [],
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
    name: 'Widget',
    component: '',
    methods: [{
      name: 'name',
      overloads: [{ args: [{ arg: '+RO', t: 'string' }] }]
    }],
    relations: [],
  },
  {
    name: 'FieldType',
    component: '',
    methods: [{
      name: 'arg',
      overloads: [{ args: [{ arg: '+RO', t: 'string' }] }]
    }],
    relations: [],
  },
]);

function findUnionRow(rows: readonly { text: string; y: number }[], fragment: string): { text: string; y: number } {
  const row: { text: string; y: number } | undefined = rows.find((item) : unknown => item.text.includes(fragment));
  const missingUnionPanelRowMessage: string = `Expected a union panel row containing ${fragment}; rendered rows: ${JSON.stringify(rows)}.`;
  assert.ok(row, missingUnionPanelRowMessage);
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
    const renderedUnionHeader: string = await header.textContent() ?? '';
    const unionHeaderPattern: RegExp = /^\u{1F500}FieldUnionT$/u;
    assert.match(renderedUnionHeader, unionHeaderPattern);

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

    const aliasPanelFollowsFirstMember: boolean = aliasPanel.y > firstPanel.y;
    assert.ok(aliasPanelFollowsFirstMember, 'The second union member should appear below the first.');
    const expandedAliasFollowsAliasName: boolean = expandedAlias.y > aliasPanel.y;
    assert.ok(expandedAliasFollowsAliasName, 'An aliased union member should show its expanded type on the following line.');
    const expandedAliasTextPattern: RegExp = /\(\u{1F3AD}FieldType\[\]\)/u;
    assert.match(expandedAlias.text, expandedAliasTextPattern);
    const thirdPanelFollowsAliasExpansion: boolean = thirdPanel.y > expandedAlias.y;
    assert.ok(thirdPanelFollowsAliasExpansion, 'The third union member should follow the alias expansion.');
    assert.equal(separatorRows.length, 2, 'Three union members should have a separator between each adjacent pair.');
    const firstSeparatorDividesFirstAndSecondPanels: boolean = separatorRows[0]!.y > firstPanel.y && separatorRows[0]!.y < aliasPanel.y;
    assert.ok(firstSeparatorDividesFirstAndSecondPanels, 'The first separator should divide the first and second member panels.');
    const secondSeparatorDividesSecondAndThirdPanels: boolean = separatorRows[1]!.y > expandedAlias.y && separatorRows[1]!.y < thirdPanel.y;
    assert.ok(secondSeparatorDividesSecondAndThirdPanels, 'The second separator should divide the second and third member panels.');
  });
}
