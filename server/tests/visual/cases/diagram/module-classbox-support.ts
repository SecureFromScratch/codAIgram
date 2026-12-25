import type { Locator } from 'playwright';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';

export const MODULE_CLASS_NAME: string = 'ModuleClassboxFixture';
export const TYPE_CLASS_NAME: string = 'RegularClassboxFixture';

function moduleClassDetails(): ClassDetailsT {
  return classDetails(MODULE_CLASS_NAME, 'module');
}

export function regularTypeClassDetails(): ClassDetailsT {
  return classDetails(TYPE_CLASS_NAME, 'type', false);
}

export function regularTypeWithDetailedMethodClassDetails(): ClassDetailsT {
  return classDetails(TYPE_CLASS_NAME);
}

export function moduleClassDetailsWithLongMethod(): ClassDetailsT {
  return onlyForTests.vv_ClassDetails.parse({
    name: MODULE_CLASS_NAME,
    component: '',
    state: 'module',
    methods: [{
      name: 'aMethodWithAnIntentionallyLongNameThatNeedsAnEllipsisNearTheBoxEdge',
      overloads: [{ args: [] }],
    }],
    relations: [],
  });
}

export function moduleClassDetailsWithPlainField(): ClassDetailsT {
  return onlyForTests.vv_ClassDetails.parse({
    name: MODULE_CLASS_NAME,
    component: '',
    state: 'module',
    methods: [
      {
        name: 'StandardSchemaV1',
        overloads: [{ args: [{ arg: '+RO', t: 'StandardSchemaV1<Input, Output>' }] }],
      },
      {
        name: 'performAction',
        overloads: [{ args: [] }],
      },
    ],
    relations: [],
  });
}

export function moduleClassDetailsWithManyMethods(): ClassDetailsT {
  const methodNames: string[] = [
    'theFirstModuleMethodHasAnIntentionallyLongNameThatUsesTheExtraModuleWidthAndMustNotBeCutOff',
    ...Array.from({ length: 27 }, (_: unknown, index: number): string => `moduleMethod${String(index + 1).padStart(2, '0')}`),
  ];
  return onlyForTests.vv_ClassDetails.parse({
    name: MODULE_CLASS_NAME,
    component: '',
    state: 'module',
    methods: methodNames.map((name: string) => ({ name, overloads: [{ args: [] }] })),
    relations: [],
  });
}

function classDetails(name: string, state: 'module' | 'type' = 'type', includeDetailedMethod: boolean = true): ClassDetailsT {
  return onlyForTests.vv_ClassDetails.parse({
    name,
    component: '',
    ...(state === 'module' ? { state } : {}),
    methods: includeDetailedMethod ? [{ name: 'performAction', overloads: [{ args: [] }] }] : [],
    relations: [{
      kind: 'REF',
      name: 'target',
      target: TYPE_CLASS_NAME,
      many: false,
    }],
  });
}

export async function renderModuleAndRegularTypeClassboxes(): Promise<void> {
  await setVisualClasses([moduleClassDetails(), regularTypeClassDetails()]);
  await page.reload();
}

export async function renderModuleAndRegularTypeMethodClassboxes(): Promise<void> {
  await setVisualClasses([moduleClassDetails(), regularTypeWithDetailedMethodClassDetails()]);
  await page.reload();
}

export async function renderClassDetailsAsClassbox(details: ClassDetailsT): Promise<void> {
  await setVisualClasses([details]);
  await page.reload();
}

export function classboxLocator(className: string): Locator {
  return page.locator(`[data-class-name="${className}"]`);
}

export async function readClassboxWidth(className: string): Promise<number> {
  await classboxLocator(className).waitFor();
  return page.evaluate(measureClassboxWidth, className);
}

function measureClassboxWidth(className: string): number {
  // UNTRUST-ALLOW-NULLISH: A missing SVG classbox border must surface as a failed visual fixture instead of a fabricated size; querySelector's nullable result is checked before reading its rendered width.
  const box: Element | null = document.querySelector(`[data-class-name="${className}"] [data-class-outer-border]`);
  if (!box) window.logAndThrow(new Error(`Missing classbox for ${className}.`));
  const measuredWidth: number = Number.parseFloat(box.getAttribute('width') ?? '0');
  return measuredWidth - 10;
}

export async function readClassboxMemberTextOrigin(className: string): Promise<number> {
  await classboxLocator(className).waitFor();
  return page.evaluate(measureClassboxMemberTextOrigin, className);
}

function measureClassboxMemberTextOrigin(className: string): number {
  // UNTRUST-ALLOW-NULLISH: Missing classbox SVG nodes mean this fixture cannot measure the requested geometry; preserving querySelector's nullable result lets the explicit setup error identify that failure.
  const classBox: Element | null = document.querySelector(`[data-class-name="${className}"]`);
  // UNTRUST-ALLOW-NULLISH: A classbox without body text cannot provide a rendered member margin; the nullable SVG lookup is checked before reading its first row.
  const bodyText: SVGTextContentElement | undefined = classBox?.querySelector('text[joint-selector="bodyText"]') || undefined;
  if (!classBox || !bodyText) window.logAndThrow(new Error(`Missing member text for ${className}.`));
  const textOriginAttribute: string = bodyText.getAttribute('x') || '';
  if (!textOriginAttribute) window.logAndThrow(new Error(`Missing member text origin for ${className}.`));
  return Number(textOriginAttribute);
}

export interface ModuleLightningGeometry {
  readonly boxLeft: number;
  readonly markerLeft: number;
  readonly markerRight: number;
  readonly markerWidth: number;
  readonly naturalMarkerWidth: number;
  readonly memberTextLeft: number;
}

export async function readModuleLightningGeometry(className: string): Promise<ModuleLightningGeometry> {
  await classboxLocator(className).waitFor();
  return page.evaluate(measureModuleLightningGeometry, className);
}

export async function readModuleMemberTextLeftInset(className: string, memberName: string): Promise<number> {
  await classboxLocator(className).waitFor();
  return page.evaluate(measureModuleMemberTextLeftInset, { className, memberName });
}

function measureModuleMemberTextLeftInset(input: { className: string; memberName: string }): number {
  // UNTRUST-ALLOW-NULLISH: Missing module SVG geometry means the field-padding fixture did not render; preserve the null result until the explicit fixture error below.
  const classBox: Element | null = document.querySelector(`[data-class-name="${input.className}"]`);
  const body: Element | null = classBox?.querySelector('rect[joint-selector="body"]') ?? null;
  const bodyText: Element | null = classBox?.querySelector('text[joint-selector="bodyText"]') ?? null;
  const rows: Element[] = bodyText ? Array.from(bodyText.querySelectorAll(':scope > tspan.v-line')) : [];
  const row: Element | undefined = rows.find((candidate: Element): boolean => (candidate.textContent ?? '').includes(input.memberName));
  const memberSpan: SVGTextContentElement | undefined = row
    ? Array.from(row.querySelectorAll(':scope > tspan')).find((span: Element): boolean => (span.textContent ?? '').includes(input.memberName)) as SVGTextContentElement | undefined
    : undefined;
  if (!classBox || !body || !memberSpan) window.logAndThrow(new Error(`Missing module member text geometry for ${input.memberName}.`));
  // UNTRUST-ALLOW-NULLISH: A detached SVG text span has no screen transform; fail the fixture instead of fabricating an inset.
  const transform: DOMMatrix | null = memberSpan.getScreenCTM();
  if (!transform) window.logAndThrow(new Error(`Missing module member text transform for ${input.memberName}.`));
  const memberIndex: number = (memberSpan.textContent ?? '').indexOf(input.memberName);
  const textStart: DOMPoint = memberSpan.getStartPositionOfChar(memberIndex);
  return new DOMPoint(textStart.x, textStart.y).matrixTransform(transform).x - body.getBoundingClientRect().left;
}

function measureModuleLightningGeometry(className: string): ModuleLightningGeometry {
  // UNTRUST-ALLOW-NULLISH: Missing module SVG geometry means the marker spacing fixture did not render; preserve those null results until the explicit fixture error below.
  const classBox: Element | null = document.querySelector(`[data-class-name="${className}"]`);
  const body: Element | null = classBox?.querySelector('rect[joint-selector="body"]') ?? null;
  const rows: Element[] = classBox ? Array.from(classBox.querySelectorAll('text[joint-selector="bodyText"] > tspan.v-line')) : [];
  const row: Element | undefined = rows.find((candidate: Element): boolean => (candidate.textContent ?? '').includes('performAction'));
  const spans: Element[] = row ? Array.from(row.querySelectorAll(':scope > tspan')) : [];
  const markerSpan: SVGTextContentElement | undefined = spans.find((span: Element): boolean => (span.textContent ?? '').includes('\u{26A1}')) as SVGTextContentElement | undefined;
  const memberSpan: SVGTextContentElement | undefined = spans.find((span: Element): boolean => (span.textContent ?? '').includes('performAction')) as SVGTextContentElement | undefined;
  if (!classBox || !body || !markerSpan || !memberSpan) window.logAndThrow(new Error(`Missing module lightning geometry for ${className}.`));
  // UNTRUST-ALLOW-NULLISH: Detached SVG marker spans have no usable screen coordinates; surface this as a failed fixture rather than returning misleading spacing.
  const markerTransform: DOMMatrix | null = markerSpan.getScreenCTM();
  const memberTransform: DOMMatrix | null = memberSpan.getScreenCTM();
  if (!markerTransform || !memberTransform) window.logAndThrow(new Error(`Missing module marker transforms for ${className}.`));
  const markerStart: DOMPoint = markerSpan.getStartPositionOfChar((markerSpan.textContent ?? '').indexOf('\u{26A1}'));
  const markerExtent: SVGRect = markerSpan.getExtentOfChar((markerSpan.textContent ?? '').indexOf('\u{26A1}'));
  const memberStart: DOMPoint = memberSpan.getStartPositionOfChar((memberSpan.textContent ?? '').indexOf('performAction'));
  const measureCanvas: HTMLCanvasElement = document.createElement('canvas');
  // UNTRUST-ALLOW-NULLISH: Canvas may not provide a 2D context in constrained browsers; the fixture cannot compare trimmed and natural lightning widths without it.
  const measureContext: CanvasRenderingContext2D | null = measureCanvas.getContext('2d');
  if (!measureContext) window.logAndThrow(new Error('Missing canvas context for natural lightning width.'));
  measureContext.font = '13px monospace';
  return {
    boxLeft: body.getBoundingClientRect().left,
    markerLeft: new DOMPoint(markerStart.x, markerStart.y).matrixTransform(markerTransform).x,
    markerRight: new DOMPoint(markerExtent.x + markerExtent.width, markerExtent.y).matrixTransform(markerTransform).x,
    markerWidth: markerExtent.width * markerTransform.a,
    naturalMarkerWidth: measureContext.measureText('\u{26A1}').width,
    memberTextLeft: new DOMPoint(memberStart.x, memberStart.y).matrixTransform(memberTransform).x,
  };
}

export async function readModuleEllipsisRightInset(className: string): Promise<number> {
  await classboxLocator(className).waitFor();
  return page.evaluate(measureModuleEllipsisRightInset, className);
}

function measureModuleEllipsisRightInset(className: string): number {
  // UNTRUST-ALLOW-NULLISH: Missing SVG classbox nodes mean the ellipsis fixture did not render; preserve querySelector's nullable result for the explicit visual setup error.
  const classBox: Element | null = document.querySelector(`[data-class-name="${className}"]`);
  // UNTRUST-ALLOW-NULLISH: A classbox without body text cannot contain a measurable ellipsis row, so retain and check the nullable browser query result.
  const bodyText: SVGTextContentElement | undefined = classBox?.querySelector('text[joint-selector="bodyText"]') || undefined;
  // UNTRUST-ALLOW-NULLISH: querySelector returns null when the rendered body border is missing; that absence must remain distinct from a real rectangle, and the explicit check below reports the incomplete SVG fixture instead of measuring a fabricated boundary.
  const body: Element | null = classBox?.querySelector('rect[joint-selector="body"]') ?? null;
  if (!classBox || !bodyText || !body) window.logAndThrow(new Error(`Missing ellipsis geometry for ${className}.`));
  const ellipsizedRows: SVGTextContentElement[] = Array.from(bodyText.querySelectorAll(':scope > tspan.v-line')).filter((row: Element): boolean => (row.textContent ?? '').endsWith('\u2026')) as SVGTextContentElement[];
  if (ellipsizedRows.length !== 1) window.logAndThrow(new Error(`Expected one ellipsized member row for ${className}, found ${ellipsizedRows.length}.`));
  const row: SVGTextContentElement = ellipsizedRows[0]!;
  // UNTRUST-ALLOW-NULLISH: Detached SVG text has no screen transform, so preserve the missing transform state until the geometry check below can report an incomplete visual fixture.
  const transform: DOMMatrix | null = row.getScreenCTM();
  if (!transform) window.logAndThrow(new Error(`Missing ellipsis transform for ${className}.`));
  const ellipsisIndex: number = (row.textContent ?? '').length - 1;
  const ellipsisBounds: SVGRect = row.getExtentOfChar(ellipsisIndex);
  const ellipsisRight: number = new DOMPoint(ellipsisBounds.x + ellipsisBounds.width, ellipsisBounds.y).matrixTransform(transform).x;
  return body.getBoundingClientRect().right - ellipsisRight;
}

export async function readClassboxMemberRows(className: string): Promise<string> {
  const classbox: Locator = classboxLocator(className);
  await classbox.waitFor();
  const rows: string = await classbox.locator('text[joint-selector="bodyText"]').textContent() ?? '';
  return rows;
}

export async function readClassboxMemberRowGeometry(className: string): Promise<readonly { text: string; y: number; characterXs: readonly number[] }[]> {
  await classboxLocator(className).waitFor();
  return page.evaluate(readMemberRowGeometry, className);
}

function readMemberRowGeometry(className: string): readonly { text: string; y: number; characterXs: readonly number[] }[] {
  // UNTRUST-ALLOW-NULLISH: Missing SVG body text means the classbox fixture did not render; return the explicit setup error instead of partial geometry.
  const bodyText: SVGTextContentElement | null = document.querySelector(`[data-class-name="${className}"] text[joint-selector="bodyText"]`);
  if (!bodyText) window.logAndThrow(new Error(`Missing member text for ${className}.`));
  return Array.from(bodyText.querySelectorAll(':scope > tspan.v-line')).map((row: Element) => {
    const bounds: DOMRect = row.getBoundingClientRect();
    const textRow: SVGTextContentElement = row as SVGTextContentElement;
    const characterXs: number[] = Array.from({ length: textRow.getNumberOfChars() }, (_: unknown, index: number): number => textRow.getExtentOfChar(index).x);
    return { text: row.textContent ?? '', y: bounds.top, characterXs };
  });
}
