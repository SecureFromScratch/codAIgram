import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import {
  MODULE_CLASS_NAME,
  moduleClassDetailsWithPlainField,
  readModuleLightningGeometry,
  readModuleEllipsisRightInset,
  readModuleMemberTextLeftInset,
  renderClassDetailsAsClassbox,
} from './module-classbox-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'aligns marked module text and keeps 1 px lightning gaps',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/25 00:00', text: 'Check that module member text starts in the same column whether a lightning marker is present or absent.' }],
  },
};

export function registerModuleClassboxPlainFieldMarginCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await renderClassDetailsAsClassbox(moduleClassDetailsWithPlainField());
    const memberTextInset: number = await readModuleMemberTextLeftInset(MODULE_CLASS_NAME, 'StandardSchemaV1');
    const markedMember: Awaited<ReturnType<typeof readModuleLightningGeometry>> = await readModuleLightningGeometry(MODULE_CLASS_NAME);
    const markedMemberTextInset: number = markedMember.memberTextLeft - markedMember.boxLeft;
    const lightningEdgeGap: number = markedMember.markerLeft - markedMember.boxLeft;
    const lightningTextGap: number = markedMember.memberTextLeft - markedMember.markerRight;
    const memberTextAlignsAcrossMarkerPresence: boolean = Math.abs(memberTextInset - markedMemberTextInset) <= 0.5;
    const lightningHasOnePixelEdgeGap: boolean = Math.abs(lightningEdgeGap - 1) <= 0.5;
    const lightningHasOnePixelTextGap: boolean = Math.abs(lightningTextGap - 1) <= 0.5;
    const markerLayoutMessage: string = `Expected equal text origins and 1 px gaps around the trimmed lightning; unmarked text inset=${memberTextInset}px, marked text inset=${markedMemberTextInset}px, edge gap=${lightningEdgeGap}px, text gap=${lightningTextGap}px.`;
    assert.ok(memberTextAlignsAcrossMarkerPresence && lightningHasOnePixelEdgeGap && lightningHasOnePixelTextGap, markerLayoutMessage);
    const ellipsisRightInset: number = await readModuleEllipsisRightInset(MODULE_CLASS_NAME);
    assert.ok(ellipsisRightInset >= 0 && ellipsisRightInset <= 7, `A long unmarked module row should use the full text width and end within 7 px of the right border; actual inset=${ellipsisRightInset}px.`);
  });
}
