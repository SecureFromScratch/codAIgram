import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import {
  MODULE_CLASS_NAME,
  moduleClassDetailsWithManyMethods,
  readClassboxMemberRowGeometry,
  readModuleEllipsisRightInset,
  renderClassDetailsAsClassbox,
} from './module-classbox-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'keeps many emoji marked module rows on separate lines',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/25 00:00', text: 'Render a module with many lightning marked methods and ensure glyphs and row geometry do not overlap.' }],
  },
};

export function registerModuleClassboxManyRowsCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await renderClassDetailsAsClassbox(moduleClassDetailsWithManyMethods());
    const rows = await readClassboxMemberRowGeometry(MODULE_CLASS_NAME);
    assert.equal(rows.length, 28, `Expected all module member rows to render; got ${rows.length}.`);
    assert.ok(rows[0]!.text.startsWith('⚡theFirstModuleMethod') && rows[0]!.text.endsWith('…'), `The long first row should retain its marker and end in an ellipsis: ${rows[0]!.text}`);
    const firstRowEllipsisInset: number = await readModuleEllipsisRightInset(MODULE_CLASS_NAME);
    assert.ok(firstRowEllipsisInset >= 0 && firstRowEllipsisInset <= 5, `The long first row should use the module width and end within 5 px of the right border; actual inset=${firstRowEllipsisInset}px.`);
    assert.ok(rows.slice(1).every((row, index) => row.text === `⚡moduleMethod${String(index + 1).padStart(2, '0')}()`), 'Every following row should preserve its lightning marker and complete method name.');
    const rowsWithBacktrackingCharacters: number[] = rows.flatMap((row, rowIndex) => row.characterXs.slice(1).some((x, index) => x < row.characterXs[index]! - 0.5) ? [rowIndex] : []);
    assert.deepEqual(rowsWithBacktrackingCharacters, [], `Text characters should advance left to right after the lightning emoji; backtracking rows=${JSON.stringify(rowsWithBacktrackingCharacters)}.`);
    const rowGaps: number[] = rows.slice(1).map((row, index) => row.y - rows[index]!.y);
    assert.ok(rowGaps.every((gap: number) => gap >= 12 && gap <= 15), `Module rows should keep distinct, evenly spaced baselines; actual row-top gaps=${JSON.stringify(rowGaps)}.`);
  });
}
