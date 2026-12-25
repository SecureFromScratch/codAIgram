import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import {
  MODULE_CLASS_NAME,
  readModuleLightningGeometry,
  renderModuleAndRegularTypeMethodClassboxes,
  TYPE_CLASS_NAME,
  readClassboxMemberTextOrigin,
} from './module-classbox-support.js';

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'places trimmed module lightning 1 px from the box edge and member text',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/25 00:00', text: 'Test that module classboxes reserve only the lightning marker width before member text.' }],
  },
};

export function registerModuleClassboxLeftMarginCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await renderModuleAndRegularTypeMethodClassboxes();
    const moduleLightning: Awaited<ReturnType<typeof readModuleLightningGeometry>> = await readModuleLightningGeometry(MODULE_CLASS_NAME);
    const moduleMemberTextOrigin: number = await readClassboxMemberTextOrigin(MODULE_CLASS_NAME);
    const regularTypeMemberTextOrigin: number = await readClassboxMemberTextOrigin(TYPE_CLASS_NAME);
    const spaceReservedForPenMarker: number = regularTypeMemberTextOrigin - moduleMemberTextOrigin;
    const penMarkerSpace: number = 8;
    const markerSpaceIsRemoved: boolean = Math.abs(spaceReservedForPenMarker - penMarkerSpace) <= 1;
    const failureMessage: string = `The module member text origin should be 8 px left of the regular type origin; module=${moduleMemberTextOrigin}px, type=${regularTypeMemberTextOrigin}px.`;
    assert.ok(markerSpaceIsRemoved, failureMessage);
    const moduleLightningLeftMargin: number = moduleLightning.markerLeft - moduleLightning.boxLeft;
    assert.ok(Math.abs(moduleLightningLeftMargin - 1) <= 0.5, `The trimmed module lightning should sit 1 px from the classbox border; actual margin=${moduleLightningLeftMargin}px.`);
    const moduleLightningTextGap: number = moduleLightning.memberTextLeft - moduleLightning.markerRight;
    assert.ok(Math.abs(moduleLightningTextGap - 1) <= 0.5, `The trimmed module lightning should have 1 px before member text; actual gap=${moduleLightningTextGap}px.`);
    const moduleLightningWidthReduction: number = moduleLightning.naturalMarkerWidth - moduleLightning.markerWidth;
    assert.ok(Math.abs(moduleLightningWidthReduction - 8) <= 1, `The module lightning should retain the 8 px glyph-space trim used for other classboxes; actual reduction=${moduleLightningWidthReduction}px.`);
  });
}
