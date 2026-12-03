import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from 'playwright';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page, setVisualClasses } from '../../test-support.js';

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
    await setVisualClasses([{
      name: 'Example',
      methods: [
        { 
          name: 'editable', 
          overloads: [[{ arg: '+RW', t: 'string' }]] 
        },
        { 
          name: 'fixed', 
          overloads: [[{ arg: '+RO', t: 'string' }]] 
        },
        { 
          name: 'run', 
          overloads: [
          [{ arg: 'names', t: 'string[]' }, { arg: 'title', t: 'string' }, { arg: 'count', t: 'number' }],
          [{ arg: 'values', t: 'readonly string[]' }, { arg: 'widget', t: 'Widget' }],
        ] 
        },
      ],
      relations: [],
      
    }]);
    await page.reload();
    const box: Locator = page.locator('[data-class-name="Example"]');
    await box.waitFor();
    const renderedRows: string[] = await box.locator('text[joint-selector="bodyText"] tspan').allTextContents();
        const assertionValue1: unknown = renderedRows.some((row: string) : unknown => row.trim() === '✏️editable: string');
assert.ok(assertionValue1);
        const assertionValue2: unknown = renderedRows.some((row: string) : unknown => row.trim() === 'fixed: string');
assert.ok(assertionValue2);
        const assertionValue3: unknown = renderedRows.every((row: string) : unknown => !row.includes('✏️') || /^\s*✏️/u.test(row));
assert.ok(assertionValue3);
    const editable: Locator = box.locator('[data-method-tooltip*="editable:"]');
        const assertionValue4: unknown = await editable.textContent() ?? '';
const assertionValue5: unknown = /^\s*✏️editable: string$/u;
assert.match(assertionValue4, assertionValue5);
    const methods: Locator = box.locator('[data-method-tooltip^="run("]');
    await methods.nth(0).hover();
    let tooltip: Locator = page.getByRole('tooltip');
    const firstArgumentLines: string[] = await tooltip.locator('.tooltip-parameter').allTextContents();
        const assertionValue6: unknown = firstArgumentLines.includes('-names: ✏️string[]');
assert.ok(assertionValue6);
        const assertionValue7: unknown = firstArgumentLines.every((line: string) : unknown => !line.includes('✏️') || /: ✏️/u.test(line));
assert.ok(assertionValue7);
    await methods.nth(1).hover();
    tooltip = page.getByRole('tooltip');
    const secondArgumentLines: string[] = await tooltip.locator('.tooltip-parameter').allTextContents();
        const assertionValue8: unknown = secondArgumentLines.includes('-widget: ✏️Widget');
assert.ok(assertionValue8);
        const assertionValue9: unknown = secondArgumentLines.every((line: string) : unknown => !line.includes('✏️') || /: ✏️/u.test(line));
assert.ok(assertionValue9);
  });
}
