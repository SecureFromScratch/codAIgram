import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const OWNER_CLASS_NAME: string = 'MarkerAlignmentOwner';
const DELEGATE_CLASS_NAME: string = 'MarkerAlignmentDelegate';
const CONNECTED_CLASS_NAME: string = 'MarkerAlignmentAnchor';
const CLASS_DETAILS: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: OWNER_CLASS_NAME,
    component: '',
    methods: [
      {
        name: 'plain',
        overloads: [{ args: [{ arg: '+RO', t: 'string' }] }]
      },
      { 
        name: 'pencilOnly', 
        overloads: [{ args: [{ arg: '+RW', t: 'string' }] }] },
      { 
        name: 'lightningOnly', 
        overloads: [{ args: [{ arg: '+RO', t: DELEGATE_CLASS_NAME }] }] },
      { 
        name: 'bothMarkers', 
        overloads: [{ args: [{ arg: '+RW', t: DELEGATE_CLASS_NAME }] }] },
    ],
    relations: [{ 
      kind: 'REF', 
      name: '', 
      target: CONNECTED_CLASS_NAME, 
      many: false }],
  },
  {
    name: DELEGATE_CLASS_NAME,
    component: '',
    state: 'delegate',
    methods: [{
      name: '',
      overloads: [{ args: [{ arg: '+RET', t: 'string' }] }]
    }],
    relations: [],
  },
  {
    name: CONNECTED_CLASS_NAME,
    component: '',
    state: 'partial',
    methods: [],
    relations: [],
  },
]);

interface MemberTextGeometry {
  readonly memberName: string;
  readonly markerText: string;
  readonly textLeft: number;
  readonly markerLeft?: number;
  readonly markerRight?: number;
  readonly markerWidth?: number;
  readonly naturalLightningWidth?: number;
  readonly finalMarkerTextGap?: number;
  readonly boxLeft: number;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'aligns class member text independently of marker emoji count',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/07 00:00', text: 'Add a visual test that aligns class member text the same with zero, one, or two marker emojis. With two emojis, put the leftmost emoji 1 px from the box border and the rightmost emoji 1 px from the leftmost emoji, without shifting the member text.', },
      { when: '2026/12/08 00:00', text: 'Fix the geometry test to measure the visible class-box border and rendered SVG text spans, and ensure the fixture remains visible under connected-node filtering.', },
      { when: '2026/12/08 00:00', text: 'Update the marker spacing test: require 1 px between the box edge and first emoji, between two emojis, and between the second emoji and the aligned member text.', },
      { when: '2026/12/08 00:00', text: 'Reduce the lightning marker’s horizontal footprint by 8 px. Add a visual assertion comparing its rendered width to its natural browser-measured width, while keeping member text aligned.', },
    ],
  },
};

export function registerMemberMarkerAlignmentCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASS_DETAILS);
    await page.reload();

    const classBox: Locator = page.locator(`[data-class-name="${OWNER_CLASS_NAME}"]`);
    await classBox.waitFor();
    const bodyText: Locator = classBox.locator('text[joint-selector="bodyText"]');
    await bodyText.waitFor();
    const memberGeometry: MemberTextGeometry[] = await page.evaluate(readMemberTextGeometry, OWNER_CLASS_NAME);
    const plainText: MemberTextGeometry | undefined = memberGeometry.find((item: MemberTextGeometry) : boolean => item.memberName === 'plain');
    const pencilText: MemberTextGeometry | undefined = memberGeometry.find((item: MemberTextGeometry) : boolean => item.memberName === 'pencilOnly');
    const lightningText: MemberTextGeometry | undefined = memberGeometry.find((item: MemberTextGeometry) : boolean => item.memberName === 'lightningOnly');
    const twoMarkerText: MemberTextGeometry | undefined = memberGeometry.find((item: MemberTextGeometry) : boolean => item.memberName === 'bothMarkers');
    const renderedMembers: string = await bodyText.textContent() ?? '';
    assert.ok(plainText, 'The fixture should render its plain member.');
    assert.ok(pencilText, 'The fixture should render its pencil-marked member.');
    assert.ok(lightningText, 'The fixture should render its lightning-marked member.');
    assert.ok(twoMarkerText, 'The fixture should render its member with both markers.');

    const alignedMemberTextPositions: number[] = [plainText.textLeft, pencilText.textLeft, lightningText.textLeft, twoMarkerText.textLeft];
    const textPositionsAreAligned: boolean = alignedMemberTextPositions.every((position: number) : boolean => Math.abs(position - plainText.textLeft) <= 0.5);
    const alignmentFailureMessage: string = `Member text starts should align despite markers: ${alignedMemberTextPositions.join(', ')}`;
    assert.equal(textPositionsAreAligned, true, alignmentFailureMessage);

    const leftMarkerMargin: number = (twoMarkerText.markerLeft ?? Number.NaN) - twoMarkerText.boxLeft;
    const leftMarkerMarginWithinTolerance: boolean = Math.abs(leftMarkerMargin - 1) <= 0.5;
    const leftMarkerMarginFailureMessage: string = `The first marker should sit 1 px from the class-box border; actual margin: ${leftMarkerMargin}px.`;
    assert.ok(leftMarkerMarginWithinTolerance, leftMarkerMarginFailureMessage);
    const markerGap: number = (twoMarkerText.markerRight ?? Number.NaN) - (twoMarkerText.markerLeft ?? Number.NaN) - (twoMarkerText.markerWidth ?? Number.NaN);
    const markerGapWithinTolerance: boolean = Math.abs(markerGap - 1) <= 0.5;
    const markerGapFailureMessage: string = `The two markers should have 1 px between them; actual gap: ${markerGap}px.`;
    assert.ok(markerGapWithinTolerance, markerGapFailureMessage);
    const finalMarkerTextGap: number = twoMarkerText.finalMarkerTextGap ?? Number.NaN;
    const finalMarkerTextGapWithinTolerance: boolean = Math.abs(finalMarkerTextGap - 1) <= 0.5;
    const finalMarkerTextGapFailureMessage: string = `The final emoji should have 1 px before the aligned member text; actual gap: ${finalMarkerTextGap}px.`;
    assert.ok(finalMarkerTextGapWithinTolerance, finalMarkerTextGapFailureMessage);
    assert.equal(twoMarkerText.markerText, '\u{270F}\u{FE0F}\u{26A1}', 'The pen marker should appear before the lightning marker.');
    const lightningWidthReduction: number = (lightningText.naturalLightningWidth ?? Number.NaN) - (lightningText.markerWidth ?? Number.NaN);
    const lightningWidthReductionWithinTolerance: boolean = Math.abs(lightningWidthReduction - 8) <= 1;
    const lightningWidthReductionFailureMessage: string = `The lightning marker should use 8 px less horizontal space; actual reduction: ${lightningWidthReduction}px.`;
    assert.ok(lightningWidthReductionWithinTolerance, lightningWidthReductionFailureMessage);
  });
}

function readMemberTextGeometry(className: string): MemberTextGeometry[] {
  // UNTRUST-ALLOW-NULLISH: The fixture may fail to render its requested class; the browser query reports that absence explicitly so the test can return no measured rows instead of dereferencing a missing SVG element.
  const classBox: Element | null = document.querySelector(`[data-class-name="${className}"]`);
  // UNTRUST-ALLOW-NULLISH: SVG querySelector returns null when the class box has no body text, and preserving that result lets the geometry reader safely reject incomplete rendered fixtures.
  const body: SVGTextContentElement | null = classBox?.querySelector('text[joint-selector="bodyText"]') ?? null;
  if (!classBox || !(classBox instanceof SVGGraphicsElement) || !body) return [];
  // UNTRUST-ALLOW-NULLISH: SVG getScreenCTM can return null for detached or non-rendered elements; this test treats that as unavailable geometry and skips the fixture measurement.
  const bodyTransform: DOMMatrix | null = body.getScreenCTM();
  // UNTRUST-ALLOW-NULLISH: A rendered class may not include its expected SVG body rectangle, so the browser query's null result is checked before any position is read.
  const boxBody: Element | null = classBox.querySelector('rect[joint-selector="body"]');
  if (!bodyTransform || !boxBody) return [];

  const rowElements: Element[] = Array.from(body.querySelectorAll(':scope > tspan.v-line'));
  const result: MemberTextGeometry[] = [];
  for (const rowElement of rowElements) {
    const row: string = rowElement.textContent ?? '';
    // UNTRUST-ALLOW-NULLISH: SVG text may not contain the expected marker prefix; match() returns null in that case and the test intentionally records an empty marker string.
    const markerMatch: RegExpMatchArray | null = row.match(/^(?:\u{26A1}|\u{270F}\u{FE0F})*/u);
    const markerText: string = markerMatch?.[0] ?? '';
    // UNTRUST-ALLOW-NULLISH: Rows can contain markers but no valid identifier, so the regular expression's null result is converted to an empty name and ignored by the fixture reader.
    const memberNameMatch: RegExpMatchArray | null = row.slice(markerText.length).match(/^([A-Za-z_][A-Za-z0-9_]*)/u);
    const memberName: string = memberNameMatch?.[1] ?? '';
    const spans: Element[] = Array.from(rowElement.querySelectorAll(':scope > tspan'));
    const memberSpan: SVGTextContentElement | undefined = spans.find((span: Element) : boolean => (span.textContent ?? '').includes(memberName)) as SVGTextContentElement | undefined;
    const firstMarkerSpan: SVGTextContentElement | undefined = spans.find((span: Element) : boolean => (span.textContent ?? '').includes('\u{270F}\u{FE0F}') || (span.textContent ?? '').includes('\u{26A1}')) as SVGTextContentElement | undefined;
    const secondMarkerSpan: SVGTextContentElement | undefined = spans.find((span: Element) : boolean => (span.textContent ?? '').includes('\u{26A1}') && firstMarkerSpan !== span) as SVGTextContentElement | undefined;
    if (memberName && memberSpan) {
      // UNTRUST-ALLOW-NULLISH: SVG text spans can lose their screen transform when rendering changes during measurement; skip that row rather than report coordinates in the wrong space.
      const memberTransform: DOMMatrix | null = memberSpan.getScreenCTM();
      const boxPosition: DOMRect = boxBody.getBoundingClientRect();
      if (!memberTransform) continue;
      const namePosition: DOMPoint = memberSpan.getStartPositionOfChar((memberSpan.textContent ?? '').indexOf(memberName));
      const geometry: MemberTextGeometry = {
        memberName,
        markerText,
        textLeft: new DOMPoint(namePosition.x, namePosition.y).matrixTransform(memberTransform).x,
        boxLeft: boxPosition.left,
      };
      const measureCanvas: HTMLCanvasElement = document.createElement('canvas');
      // UNTRUST-ALLOW-NULLISH: Canvas 2D context creation is browser-controlled and may be unavailable, in which case natural glyph width cannot be measured and the width comparison is omitted.
      const measureContext: CanvasRenderingContext2D | null = measureCanvas.getContext('2d');
      if (measureContext) measureContext.font = '13px monospace';
      const naturalLightningWidth: number | undefined = markerText.includes('\u{26A1}') && measureContext
        ? measureContext.measureText('\u{26A1}').width
        : undefined;
      const finalMarkerSpan: SVGTextContentElement | undefined = secondMarkerSpan ?? firstMarkerSpan;
      const finalMarkerTextGap: number | undefined = finalMarkerSpan ? geometry.textLeft - finalMarkerSpan.getBoundingClientRect().right : undefined;
      if (firstMarkerSpan) {
        // UNTRUST-ALLOW-NULLISH: SVG marker spans may not have a current transform; only measure marker coordinates when the browser supplies a screen matrix for that span.
        const markerTransform: DOMMatrix | null = firstMarkerSpan.getScreenCTM();
        if (markerTransform) {
          const markerStart: DOMPoint = firstMarkerSpan.getStartPositionOfChar(0);
          const markerExtent: DOMRect = firstMarkerSpan.getExtentOfChar(0);
          const markerRight: number = secondMarkerSpan?.getBoundingClientRect().left ?? new DOMPoint(markerExtent.x + markerExtent.width, markerExtent.y).matrixTransform(markerTransform).x;
          result.push({
            ...geometry,
            markerLeft: new DOMPoint(markerStart.x, markerStart.y).matrixTransform(markerTransform).x,
            markerRight,
            markerWidth: markerExtent.width * markerTransform.a,
            ...(typeof naturalLightningWidth === 'number' ? { naturalLightningWidth } : {}),
            ...(typeof finalMarkerTextGap === 'number' ? { finalMarkerTextGap } : {}),
          });
          continue;
        }
      }
      result.push(geometry);
    }
  }
  return result;
}
