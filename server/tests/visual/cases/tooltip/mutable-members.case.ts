import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page, setVisualClassesFromJson } from '../../test-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'marks writable attributes and mutable method arguments with a pencil',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/11/15 23:42', text: 'add visual test: attributes that are NOT readonly have a pen/pencil (or similar) emoji prefixing them\nthe same is true for moutable method args in overloads (note that string is NOT mutable ever, neither is number afaik)' },
      { when: '2026/11/16 00:00', text: "I don't see these tests: add visual test: attributes that are NOT readonly have a pen/pencil (or similar) emoji prefixing them the same is true for moutable method args in overloads (note that string is NOT mutable ever, neither is number afaik)" },
      { when: '2026/11/16 12:30', text: "adjust visual tests regarding having pencil before class member - the pencil should be before the type, no space between it and the type, cancel attribute's indentation." },
      { when: '2026/11/25', text: 'Classbox members put the pencil before the member name; tooltip arguments put it immediately before the type.' },
    ],
  },
};

export function registerMutableMembersCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClassesFromJson([{
      name: 'Example',
      component: '',
      methods: [
          {
            name: 'editable',
            overloads: [{ args: [{ arg: '+RW', t: 'string' }] }]
        },
          {
            name: 'fixed',
            overloads: [{ args: [{ arg: '+RO', t: 'string' }] }]
        },
          {
            name: 'run',
            overloads: [
              {
                args: [{ arg: 'names', t: 'string[]' }, { arg: 'title', t: 'string' }, { arg: 'count', t: 'number' }]
              },
              {
                args: [{ arg: 'values', t: 'readonly string[]' }, { arg: 'widget', t: 'Widget' }]
              },
            ]
        },
        ],
      relations: [],

    }]);
    await page.reload();
    const box: Locator = page.locator('[data-class-name="Example"]');
    await box.waitFor();
    const renderedRows: string[] = await box.locator('text[joint-selector="bodyText"] tspan').allTextContents();
    const editableMemberHasPencil: boolean = renderedRows.some((row: string) : unknown => row.trim() === '✏️editable: string');
    assert.ok(editableMemberHasPencil);
    const readonlyMemberHasNoPencil: boolean = renderedRows.some((row: string) : unknown => row.trim() === 'fixed: string');
    assert.ok(readonlyMemberHasNoPencil);
    const memberPencilsPrecedeNames: boolean = renderedRows.every((row: string) : unknown => !row.includes('✏️') || /^\s*✏️/u.test(row));
    assert.ok(memberPencilsPrecedeNames);
    const editableMarker: Locator = box.locator('text[joint-selector="bodyText"] tspan[x="1"]');
    const editableMarkerText: string = await editableMarker.textContent() ?? '';
    const editableMarkerPattern: RegExp = new RegExp("^\\s*" + String.fromCodePoint(0x270F, 0xFE0F) + "\\s*$", "u");
    assert.match(editableMarkerText, editableMarkerPattern);
    const methods: Locator = box.locator('[data-method-tooltip^="run("]');
    await methods.nth(0).hover();
    let tooltip: Locator = page.getByRole('tooltip');
    const firstArgumentLines: string[] = await tooltip.locator('.tooltip-parameter').allTextContents();
    const mutableNamesArgumentHasPencilBeforeType: boolean = firstArgumentLines.includes('-names: ✏️string[]');
    assert.ok(mutableNamesArgumentHasPencilBeforeType);
    const firstTooltipPencilsPrecedeTypes: boolean = firstArgumentLines.every((line: string) : unknown => !line.includes('✏️') || /: ✏️/u.test(line));
    assert.ok(firstTooltipPencilsPrecedeTypes);
    await methods.nth(1).hover();
    tooltip = page.getByRole('tooltip');
    const secondArgumentLines: string[] = await tooltip.locator('.tooltip-parameter').allTextContents();
    const mutableWidgetArgumentHasPencilBeforeType: boolean = secondArgumentLines.includes('-widget: ✏️Widget');
    assert.ok(mutableWidgetArgumentHasPencilBeforeType);
    const secondTooltipPencilsPrecedeTypes: boolean = secondArgumentLines.every((line: string) : unknown => !line.includes('✏️') || /: ✏️/u.test(line));
    assert.ok(secondTooltipPencilsPrecedeTypes);
  });
}
