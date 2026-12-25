import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { dia, shapes, routers } from '@joint/core';
import { TypeExpression, StringLiteral, GenerifiedCodingIdentifier, type ClassDetailsT, type ClassMemberOverloadT, type ClassMemberT, type CompositeTypeValueT } from '@codaigram/shared/class-types';
import { Filepath } from '@codaigram/shared/file-and-path';
import { IsoDateTime } from '@codaigram/shared/iso-date-time';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import { JsonMap } from '@untrust/vv/zod';
import type { Result } from 'neverthrow';
import type { ArchitecturalModule } from '../architecture/index';
import type { ClassContextMenuT, EffectCleanupT, BridgeConnectionStatusT } from '../ui-state/index';
import { Model } from '../model-current/index';
import type { Diagram, Relation } from '../model/index';
import { formatMember, type MemberDisplay, type Parameter } from '../signatures/index';
import { scheduleClick } from '../click-timer/index';
import type { MemberChangeStatusT } from '../class-inventory-api/index';

export declare abstract class CanvasModule extends ArchitecturalModule {}

type SourceCodeStateT = 'not-requested' | 'loading' | 'loaded' | 'unavailable';

interface ActualCodeScrollbarDrag {
  element: HTMLElement;
  startY: number;
  startScrollTop: number;
  scrollRange: number;
  thumbRange: number;
}
type TooltipStateT = { visible: false } | {
  visible: true;
  index: number;
  left: number;
  top: number;
  anchorTop: number };

type ClassTooltipStateT = { visible: false } | {
  visible: true;
  name: string;
  sourceFile: string;
  modifiedAt: string;
  sourceCodeState: SourceCodeStateT;
  sourceCode: string;
  modelJson: string;
  left: number;
  top: number;
  anchorX: number;
  anchorY: number;
};

type VisibleClassTooltipT = Extract<ClassTooltipStateT, { visible: true }>;

interface ClassTooltipViewProps {
  tooltip: VisibleClassTooltipT;
  // UNTRUST-ALLOW-NULLISH: React attaches this ref after mounting, so the DOM element is legitimately absent during initial render and after unmount.
  tooltipRef: React.RefObject<HTMLDivElement | null>;
  onActualCodeMouseDown: (event: React.MouseEvent<HTMLElement>) => void;
  // UNTRUST-ALLOW-BOOLEAN: This is a binary presentation toggle with explicit meaning in its field name; an enum adds conversion noise without adding another valid state.
  showModelJson: boolean;
}

interface MethodTooltipProps {
  member: MemberDisplay;
  left: number;
  top: number;
  anchorTop: number;
}

interface CanvasFocusRequest {
  className: string;
  revision: number;
}

interface CanvasProps {
  diagram: Diagram;
  // TEMPORARY COMPONENT FILTER FEATURE: Unknown type references are omitted while a component-scoped graph is active.
  // UNTRUST-ALLOW-BOOLEAN: Filtering is a binary rendering mode; this field name and its inverse use make both states clear without a redundant enum.
  componentFilterActive: boolean;
  partialRetention: 'retain' | 'discard';
  visible: readonly string[];
  focusRequest: CanvasFocusRequest;
  bridgeConnectionStatus: BridgeConnectionStatusT;
  onConnect: () => void;
  onSelect: (name: string, exclusive: boolean) => void;
  onEditChain: (name: string) => void;
  onAskAbout: (className: string, memberName: string) => void;
  onGetActualCode: (className: string, sourceFile: string) => Promise<string>;
}

interface ClassBoxAnnotationAttributes {
  'data-method-tooltip': string;
  'data-method-index': string;
  'data-member-change': string;
  fill: string;
  'text-decoration'?: string;
  'aria-describedby': string;
  tabindex: number;
}

interface ClassBoxAnnotation {
  start: number;
  end: number;
  attrs: ClassBoxAnnotationAttributes | { x: number; textLength?: number; lengthAdjust?: string };
}

interface ConnectorHoverBinding {
  element: SVGElement;
  onMouseEnter: EventListener;
  onMouseLeave: EventListener;
}

type ConnectorSideT = 'left' | 'right' | 'top' | 'bottom';
type ConnectorEndT = 'source' | 'target';

interface ConnectorRoute {
  readonly link: dia.Link;
  readonly sourceName: string;
  readonly targetName: string;
}

interface ConnectorPort {
  readonly route: ConnectorRoute;
  readonly endpoint: ConnectorEndT;
  readonly nodeName: string;
  readonly otherNodeName: string;
  readonly side: ConnectorSideT;
}

function sourceCodeState(showCode: boolean, cachedCode: string | undefined, sourceFile: string | undefined): SourceCodeStateT {
  if (!showCode) return 'not-requested';
  if (cachedCode) return 'loaded';
  if (sourceFile) return 'loading';
  return 'unavailable';
}

function actualCodeIndentUnit(lines: readonly string[]): number {
  const openingBraceLine: number = lines.findIndex((line: string) : unknown => line.includes('{'));
  if (openingBraceLine < 0) return 3;
  // UNTRUST-ALLOW-NULLISH: An empty code block has no first content line, so use the documented three-space continuation indentation as its fallback.
  const firstIndentedLine: string | undefined = lines.slice(openingBraceLine + 1).find((line: string) : unknown => line.trim().length > 0);
  // UNTRUST-ALLOW-NULLISH: No first content line exists when the code block is empty; retaining the standard three-space indent keeps wrapping deterministic.
  if (firstIndentedLine === undefined) return 3;
  return /^[ ]*/u.exec(firstIndentedLine)?.[0].length || 3;
}

function actualCodeMarkup(source: string): React.ReactNode {
  const lines: readonly string[] = source.split(/\r?\n/u);
  const indentUnit: number = actualCodeIndentUnit(lines);
  return lines.map((line: string, index: number) : ReactElement => actualCodeLine(line, index, indentUnit));
}

function actualCodeLine(line: string, index: number, indentUnit: number): ReactElement {
  const lineIndent: number = /^[ ]*/u.exec(line)?.[0].length ?? 0;
  const continuationIndent: number = lineIndent + indentUnit;
  return <Fragment key={index}>{index > 0 ? '\n' : ''}<span
    className="actual-code-line"
    style={{
      paddingLeft: `${continuationIndent}ch`,
      textIndent: `-${continuationIndent}ch` }}
  >{line}</span></Fragment>;
}

function fitText(text: string, maxWidth: number, font: string): string {
  // UNTRUST-ALLOW-NULLISH: Browser canvas context creation may fail; the boundary is checked immediately and the display falls back to a safe ellipsis.
  const context: CanvasRenderingContext2D | null = document.createElement('canvas').getContext('2d');
  if (!context) return '…';
  context.font = font;
  if (context.measureText(text).width <= maxWidth) return text;
  const characters: string[] = Array.from(text);
  let prefix: string = '';
  for (let index: number = 0; index < characters.length; index++) {
    const candidate: string = prefix + (characters.at(index) ?? '');
    if (context.measureText(`${candidate}…`).width > maxWidth) break;
    prefix = candidate;
  }
  return `${prefix}…`;
}

function fitMemberText(text: string, classBoxWidth: number = 200, moduleClassBox: boolean = false): string {
  const markers: string = /^(?:\u{270F}\u{FE0F}|\u{26A1})*/u.exec(text)?.[0] ?? '';
  const hasModuleLightning: boolean = moduleClassBox && markers.includes('\u{26A1}');
  const availableTextWidth: number = hasModuleLightning
    ? classBoxWidth + 6
    : moduleClassBox
      ? classBoxWidth - moduleMemberTextOrigin() - 1
    : classBoxWidth - 32 + measuredTextWidth(markers, '13px monospace');
  return fitText(text, availableTextWidth, '13px monospace');
}

function measuredTextWidth(text: string, font: string): number {
  // UNTRUST-ALLOW-NULLISH: Canvas context creation can return null in constrained browsers; keep marker placement deterministic with a character-width fallback when measurement is unavailable.
  const context: CanvasRenderingContext2D | null = document.createElement('canvas').getContext('2d');
  if (!context) return text.length * 8;
  context.font = font;
  return context.measureText(text).width;
}

function moduleMemberTextOrigin(): number {
  const lightningWidthAfterTrim: number = Math.max(1, measuredTextWidth('\u{26A1}', '13px monospace') - 8);
  return 1 + lightningWidthAfterTrim + 1;
}

function memberAnnotations(members: readonly MemberDisplay[], statuses: readonly (MemberChangeStatusT | 'normal')[] | undefined, firstMethodIndex: number, classBoxWidth: number = 200, moduleClassBox: boolean = false): ClassBoxAnnotation[] {
  const annotations: ClassBoxAnnotation[] = [];
  let characterOffset: number = 0;
  for (const [index, member] of members.entries()) {
    const row: string = fitMemberText(member.text, classBoxWidth, moduleClassBox);
    const leadingMarkerText: string = row.match(/^(?:\u{270F}\u{FE0F}|\u{26A1})*/u)?.[0] ?? '';
    const memberTextStart: number = Array.from(leadingMarkerText).length;
    const rowCharacterCount: number = Array.from(row).length;
    const memberStatus: MemberChangeStatusT | 'normal' = statuses?.at(index) ?? 'normal';
    annotations.push({
      start: characterOffset + memberTextStart,
      end: characterOffset + rowCharacterCount,
      attrs: {
        'data-method-tooltip': member.tooltip,
        'data-method-index': String(firstMethodIndex + index),
        'data-member-change': memberStatus,
        fill: memberStatus === 'changed' ? '#2563eb' : '#24324b',
        'text-decoration': memberStatus === 'deleted' ? 'line-through' : 'none',
        'aria-describedby': 'method-tooltip',
        tabindex: 0,
      },
    });
    const markerPattern: RegExp = /\u{270F}\u{FE0F}|\u{26A1}/gu;
    const markerMatches: RegExpExecArray[] = Array.from(row.matchAll(markerPattern));
    let markerPosition: number = 1;
    for (const marker of markerMatches) {
      const markerOffset: number = Array.from(row.slice(0, marker.index)).length;
      const markerCharacterCount: number = Array.from(marker[0]).length;
      const isLightning: boolean = marker[0] === '\u{26A1}';
      const naturalMarkerWidth: number = measuredTextWidth(marker[0], '13px monospace');
      const renderedMarkerWidth: number = isLightning ? Math.max(1, naturalMarkerWidth - 8) : naturalMarkerWidth;
      const isOnlyMarker: boolean = markerMatches.length === 1;
      const markerX: number = moduleClassBox && isLightning && isOnlyMarker ? 1 : markerPosition + (isLightning && isOnlyMarker ? 8 : 0);
      annotations.push({
        start: characterOffset + markerOffset,
        end: characterOffset + markerOffset + markerCharacterCount,
        attrs: {
          x: markerX,
          ...(isLightning ? {
            textLength: renderedMarkerWidth,
            lengthAdjust: 'spacingAndGlyphs',
          } : {}),
        },
      });
      markerPosition += renderedMarkerWidth + 1;
    }
    const markerLength: number = markerMatches.reduce((longest: number, marker: RegExpExecArray) : number => Math.max(longest, Array.from(row.slice(0, marker.index + marker[0].length)).length), 0);
    if (characterOffset + markerLength < characterOffset + rowCharacterCount) annotations.push({
      start: characterOffset + markerLength,
      end: characterOffset + rowCharacterCount,
      attrs: { x: moduleClassBox ? markerMatches.length > 0 ? markerPosition : moduleMemberTextOrigin() : 31 },
    });
    characterOffset += rowCharacterCount + 1;
    if (member.aliasExpansion) {
      const aliasExpansionRow: string = fitText(member.aliasExpansion, 160, '13px monospace');
      annotations.push({
        start: characterOffset,
        end: characterOffset + aliasExpansionRow.length,
        attrs: { x: 32 },
      });
      characterOffset += Array.from(aliasExpansionRow).length + 1;
    }
  }
  return annotations;
}

function ClassTooltipView({ tooltip, tooltipRef, onActualCodeMouseDown, showModelJson }: ClassTooltipViewProps): ReactElement {
  return <div ref={tooltipRef} role="tooltip" className="method-tooltip" style={{ left: tooltip.left, top: tooltip.top }}>
    <strong>{tooltip.name}</strong>
    {tooltip.sourceFile && <div>File: {tooltip.sourceFile}</div>}
    {tooltip.modifiedAt && <div>Modified: <time dateTime={tooltip.modifiedAt}>{tooltip.modifiedAt}</time></div>}
    {showModelJson && <pre data-model-json="">{tooltip.modelJson}</pre>}
    {tooltip.sourceCodeState !== 'not-requested' && <>
      <hr />
      {tooltip.sourceCodeState === 'loaded' && <pre className="actual-code-snippet" onMouseDown={onActualCodeMouseDown}>{actualCodeMarkup(tooltip.sourceCode)}</pre>}
      {tooltip.sourceCodeState === 'unavailable' && <div>Code unavailable</div>}
      {tooltip.sourceCodeState === 'loading' && <div>Loading code…</div>}
    </>}
  </div>;
}

function argumentColor(index: number): string { return `hsl(${(index * 137.508) % 360} 85% 78%)`; }

function classModelJson(name: string): string {
  const model: Result<ClassDetailsT, Error> = Model.current.tryGetModel(name);
  // UNTRUST-ALLOW-NULLISH: JSON.stringify requires null to mean that no replacer is supplied; passing this documented sentinel preserves normal JSON formatting without changing model data.
  return JSON.stringify(model.isOk() ? model.value : { name }, null, 2);
}

function compositeTypeText(type: CompositeTypeValueT): string {
  if (type instanceof TypeExpression) return type.exposeUnchecked();
  if (Array.isArray(type)) return type.map((value: StringLiteral) : string => `'${value.exposeUnchecked()}'`).join(' | ');
  return `{ ${Array.from((type as JsonMap<CodingIdentifier, CompositeTypeValueT>).entries(), ([name, value]: readonly [CodingIdentifier, CompositeTypeValueT]) : string => `${name.exposeUnchecked()}: ${compositeTypeText(value)}`).join(', ')} }`;
}

const GRAPH_TYPE_EXCLUSIONS: ReadonlySet<string> = new Set<string>([
  'string', 'number', 'boolean', 'bigint', 'symbol', 'undefined', 'null', 'void', 'never', 'unknown', 'any', 'object',
  'integer', 'positive', 'datetime', 'Array', 'ReadonlyArray', 'Promise', 'Map', 'ReadonlyMap', 'Set', 'ReadonlySet',
  'WeakMap', 'WeakSet', 'Record', 'Partial', 'Required', 'Readonly', 'Pick', 'Omit', 'Exclude', 'Extract',
  'NonNullable', 'ReturnType', 'Parameters', 'ConstructorParameters', 'InstanceType', 'ThisType', 'Awaited',
  'Date', 'RegExp', 'Error', 'Function', 'Object', 'String', 'Number', 'Boolean', 'keyof', 'typeof', 'infer',
  'extends', 'readonly', 'new', 'this', 'true', 'false',
]);

function graphTypeIdentifiers(type: CompositeTypeValueT): string[] {
  if (type instanceof TypeExpression) return Array.from(type.exposeUnchecked().matchAll(/[A-Za-z_$][A-Za-z0-9_$]*/gu), (match: RegExpMatchArray) : string => match[0]).filter((name: string) : unknown => !GRAPH_TYPE_EXCLUSIONS.has(name));
  if (Array.isArray(type)) return [];
  return Array.from((type as JsonMap<CodingIdentifier, CompositeTypeValueT>).entries(), ([, value]: readonly [CodingIdentifier, CompositeTypeValueT]): CompositeTypeValueT => value).flatMap(graphTypeIdentifiers);
}

function typeCanHoldMethods(type: CompositeTypeValueT, visited: ReadonlySet<string> = new Set<string>()): boolean {
  if (type instanceof TypeExpression) {
    const expression: string = type.exposeUnchecked();
    if (expression.includes('=>') || /\bFunction\b/u.test(expression)) return true;
    return graphTypeIdentifiers(type).some((name: string) : boolean => typeIdentifierCanHoldMethods(name, visited));
  }
  if (Array.isArray(type)) return false;
  return Array.from((type as JsonMap<CodingIdentifier, CompositeTypeValueT>).entries(), ([, value]: readonly [CodingIdentifier, CompositeTypeValueT]): CompositeTypeValueT => value).some((value: CompositeTypeValueT) : boolean => typeCanHoldMethods(value, visited));
}

function typeIdentifierCanHoldMethods(name: string, visited: ReadonlySet<string>): boolean {
  if (visited.has(name)) return false;
  const candidate: Result<ClassDetailsT, Error> = Model.current.tryGetModel(name);
  if (!candidate.isOk()) return false;
  if (candidate.value.state === 'delegate') return true;
  // UNTRUST-ALLOW-NULLISH: Alias declarations omit aliasType when no underlying type is available, so this guard stops recursion for incomplete alias models.
  if (candidate.value.state !== 'alias' || candidate.value.aliasType === undefined) return false;
  return typeCanHoldMethods(candidate.value.aliasType, new Set<string>([...visited, name]));
}

function classCanHoldMethods(details: ClassDetailsT): boolean {
  if (details.state === 'union' && details.aliasType !== undefined && typeCanHoldMethods(details.aliasType)) return true;
  return details.methods.some((member: ClassMemberT) : boolean => member.overloads.some((overload: ClassMemberOverloadT) : boolean => {
    if (overload.args.length === 0 || overload.args.some((field) : boolean => field.arg === '+RET' || !argumentName(field.arg).startsWith('+'))) return true;
    return overload.args.some((field) : boolean => typeCanHoldMethods(field.t));
  }));
}

function classIsPlainData(details: ClassDetailsT): boolean {
  if (details.state === 'union') return !classCanHoldMethods(details);
  const hasDataFields: boolean = details.methods.some((member: ClassMemberT) : boolean => member.overloads.some((overload: ClassMemberOverloadT) : boolean =>
    overload.args.some((field) : boolean => argumentName(field.arg).startsWith('+') && field.arg !== '+RET')));
  return hasDataFields && !classCanHoldMethods(details);
}

function argumentName(value: string | CodingIdentifier | GenerifiedCodingIdentifier): string { return value instanceof CodingIdentifier || value instanceof GenerifiedCodingIdentifier ? value.exposeUnchecked() : value; }

function packGraphBoxes(nodes: readonly dia.Element[], firstY: number, horizontalGap: number, verticalGap: number, graphWidth: number): number {
  let x: number = 20;
  let y: number = firstY;
  let rowHeight: number = 0;
  let bottom: number = firstY;
  for (const node of nodes) {
    const size: { width: number; height: number } = node.size();
    if (x + size.width > graphWidth - 20 && x > 20) {
      x = 20;
      y += rowHeight + verticalGap;
      rowHeight = 0;
    }
    node.position(x, y);
    x += size.width + horizontalGap;
    rowHeight = Math.max(rowHeight, size.height);
    bottom = Math.max(bottom, y + size.height);
  }
  return bottom;
}

// TEMPORARY COMPONENT FILTER FEATURE: Do not create placeholder nodes for classes absent from a component-scoped model.
function graphClassTargets(name: string, visited: ReadonlySet<string> = new Set<string>(), showUnmodeledTargets: boolean = true): string[] {
  if (visited.has(name)) return [];
  const model: Result<ClassDetailsT, Error> = Model.current.tryGetModel(name);
  if (!model.isOk() || model.value.state === 'deleted') return model.isOk() || !showUnmodeledTargets ? [] : [name];
  if (model.value.state !== 'alias') return [name];
  // UNTRUST-ALLOW-NULLISH: Alias classes may be incomplete while being edited; without an alias target there are no graph nodes to traverse.
  // UNTRUST-ALLOW-NULLISH: Alias classes may be incomplete while being edited; without a target type there are no graph nodes to traverse or display.
  if (model.value.aliasType === undefined) return [];
  const nextVisited: Set<string> = new Set<string>(visited);
  nextVisited.add(name);
  return graphTypeIdentifiers(model.value.aliasType).flatMap((target: string) : string | readonly string[] => graphClassTargets(target, nextVisited, showUnmodeledTargets));
}

function MethodTooltip({ member, left, top, anchorTop }: MethodTooltipProps) {
  const parameters: readonly Parameter[] = member.parameters ?? [];
  // UNTRUST-ALLOW-NULLISH: React DOM refs are null before mounting and after unmounting; the layout effect checks the ref before measuring the tooltip.
  const tooltipRef: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
  useLayoutEffect(function positionMethodTooltip(): void {
    if (!tooltipRef.current || !tooltipRef.current.parentElement) return;
    const element: HTMLDivElement = tooltipRef.current;
    if (!element.parentElement) return;
    const container: DOMRect = element.parentElement.getBoundingClientRect();
    const bounds: DOMRect = element.getBoundingClientRect();
    const minTop: number = Math.max(8, 8 - container.top);
    const maxBottom: number = Math.min(container.height - 8, window.innerHeight - container.top - 8);
    const minLeft: number = Math.max(8, 8 - container.left);
    const maxRight: number = Math.min(container.width - 8, window.innerWidth - container.left - 8);
    const desiredTop: number = top + bounds.height <= maxBottom ? top : anchorTop - bounds.height - 6;
    element.style.top = `${Math.max(minTop, Math.min(desiredTop, maxBottom - bounds.height))}px`;
    element.style.left = `${Math.max(minLeft, Math.min(left, maxRight - bounds.width))}px`;
  }, [member, left, top, anchorTop]);
  return <div id="method-tooltip" ref={tooltipRef} role="tooltip" className="method-tooltip" style={{ left, top }}>
    {member.parameters && <><div className="tooltip-signature"><strong>{member.text.replace(/\(\)$/u, '')}</strong><span className="tooltip-paren">(</span>{parameters.map((parameter: Parameter, index: number) : ReactElement => <span key={`${index}-${parameter.name}`}><span className={`argument-color-${index}`} style={{ color: argumentColor(index) }}>{parameter.name}</span>{index + 1 < parameters.length && <span className="tooltip-punctuation">, </span>}</span>)}<span className="tooltip-paren">)</span></div>{parameters.length > 0 && <div className="tooltip-parameters">{parameters.map((parameter: Parameter, index: number) : ReactElement => <Fragment key={`${index}-${parameter.name}`}><div className="tooltip-parameter"><span className="tooltip-dash">-</span><span className={`argument-color-${index}`} style={{ color: argumentColor(index) }}>{parameter.name}</span><span className="tooltip-punctuation">: </span><span className="tooltip-type">{parameter.type}</span></div>{parameter.aliasExpansion && <div className="tooltip-parameter-expansion">{parameter.aliasExpansion.trimStart()}</div>}</Fragment>)}</div>}</>}
    {!member.parameters && <div className="tooltip-signature">{member.tooltip}</div>}
  </div>;
}

export function Canvas({ diagram, componentFilterActive, partialRetention, visible, focusRequest, bridgeConnectionStatus, onConnect, onSelect, onEditChain, onAskAbout, onGetActualCode }: CanvasProps) {
  const [tooltip, setTooltip]: [TooltipStateT, React.Dispatch<React.SetStateAction<TooltipStateT>>] = useState<TooltipStateT>({ visible: false });
  const [classTooltip, setClassTooltip]: [ClassTooltipStateT, React.Dispatch<React.SetStateAction<ClassTooltipStateT>>] = useState<ClassTooltipStateT>({ visible: false });
  // UNTRUST-ALLOW-NULLISH: React keeps this ref empty before the conditional tooltip node mounts and clears it afterward; the layout effect explicitly handles both lifecycle states.
  const classTooltipRef: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
  const [contextMenu, setContextMenu]: [ClassContextMenuT, React.Dispatch<React.SetStateAction<ClassContextMenuT>>] = useState<ClassContextMenuT>({ status: 'closed' });
  const [showActualCode, setShowActualCode]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = useState<boolean>(false);
  const [showModelJson, setShowModelJson]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = useState<boolean>(false);
  const [actualCodeCache, setActualCodeCache]: [ReadonlyMap<string, string>, React.Dispatch<React.SetStateAction<ReadonlyMap<string, string>>>] = useState<ReadonlyMap<string, string>>(new Map<string, string>());
  const actualCodeRequests: React.RefObject<Set<string>> = useRef<Set<string>>(new Set<string>());
  // UNTRUST-ALLOW-NULLISH: The drag ref starts empty and is populated only during an active scrollbar gesture; DOM movement handlers must ignore that idle state.
  const actualCodeScrollbarDrag: React.RefObject<ActualCodeScrollbarDrag | null> = useRef<ActualCodeScrollbarDrag | null>(null);
  // UNTRUST-ALLOW-NULLISH: React initializes DOM refs as null before mounting and clears them on unmount; this boundary is checked before any DOM access.
  const host: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
  const graphScroll: React.RefObject<{ left: number; top: number }> = useRef({ left: 0, top: 0 });
  const lastFocusedRevision: React.RefObject<number> = useRef<number>(0);
  useEffect(function registerActualCodeDragListeners(): EffectCleanupT {
    function handleMove(event: MouseEvent): void {
      // UNTRUST-ALLOW-NULLISH: No drag record exists outside a scrollbar gesture; returning early prevents mouse movement from changing the code panel.
      const drag: ActualCodeScrollbarDrag | null = actualCodeScrollbarDrag.current;
      if (!drag) return;
      drag.element.scrollTop = drag.startScrollTop + ((event.clientY - drag.startY) / drag.thumbRange) * drag.scrollRange;
      event.preventDefault();
    }
    // UNTRUST-ALLOW-NULLISH: Clearing this ref marks the end of a gesture, and the move handler treats that empty state as inactive.
    // UNTRUST-ALLOW-NULLISH: A completed drag has no active gesture state; clearing the ref makes subsequent mouse movement a no-op until another drag begins.
    const stopDragging = (): void => { actualCodeScrollbarDrag.current = null; };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', stopDragging);
    return function removeActualCodeDragListeners(): void {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', stopDragging);
    };
  }, []);
  useEffect(function registerActualCodeWheelListener(): EffectCleanupT {
    function handleCodeWheel(event: WheelEvent): void {
      // UNTRUST-ALLOW-NULLISH: Wheel events may originate from a non-element target; this null sentinel lets the following lookup safely skip such events.
      const eventTarget: Element | null = event.target instanceof Element ? event.target : null;
      // UNTRUST-ALLOW-NULLISH: The code panel can be absent during layout changes; the element guard below makes wheel handling a no-op until it is mounted.
      const codeBlock: Element | null = eventTarget?.closest('.actual-code-snippet') ?? document.querySelector('.actual-code-snippet');
      if (!(codeBlock instanceof HTMLElement)) return;
      const bounds: DOMRect = codeBlock.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) return;
      event.preventDefault();
      codeBlock.scrollTop += event.deltaY;
    }
    window.addEventListener('wheel', handleCodeWheel, { capture: true, passive: false });
    return function removeActualCodeWheelListener(): void { window.removeEventListener('wheel', handleCodeWheel, true); };
  }, []);
  useLayoutEffect(function drawDiagramEffect(): EffectCleanupT | void {
    if (!host.current) return;
    const canvasHost: HTMLDivElement = host.current;
    const graphWidth: number = Math.max(window.innerWidth, canvasHost.clientWidth);
    const graph: dia.Graph = new dia.Graph({}, { cellNamespace: shapes });
    const surface: HTMLDivElement = document.createElement('div');
    const connectorElements: SVGElement[] = [];
    const connectorRoutes: ConnectorRoute[] = [];
    const routingFallbacks: Map<shapes.standard.Link, boolean> = new Map();
    const connectorHoverBindings: ConnectorHoverBinding[] = [];
    canvasHost.appendChild(surface);
    const paper: dia.Paper = new dia.Paper({
      el: surface,
      model: graph,
      width: graphWidth,
      height: Math.max(canvasHost.clientHeight, 700),
      gridSize: 20,
      drawGrid: true,
      interactive: false,
      cellViewNamespace: shapes,
      background: { color: '#f8fafc' } });
    const graphTopPadding: number = window.innerHeight * 0.01;
    function formatClassMember(member: string, name: string): MemberDisplay {
      const details: Result<ClassDetailsT, Error> = Model.current.tryGetModel(name);
      const writable: string[] = details.isOk() ? details.value.methods.filter((item) : unknown => item.overloads.some((overload) : unknown => overload.args.some((field) : unknown => field.arg === '+RW' || field.arg === '+SET'))).map((item) : string => item.name instanceof CodingIdentifier ? item.name.exposeUnchecked() : item.name) : [];
      const delegateTypes: string[] = Model.current.getClassNames().filter((className: string) : unknown => {
        const classDetails: Result<ClassDetailsT, Error> = Model.current.tryGetModel(className);
        return classDetails.isOk() && classDetails.value.state === 'delegate';
      });
      const aliasTypes: Map<string, string> = new Map<string, string>();
      for (const className of Model.current.getClassNames()) {
        const classDetails: Result<ClassDetailsT, Error> = Model.current.tryGetModel(className);
        if (classDetails.isOk() && classDetails.value.state === 'alias' && classDetails.value.aliasType !== undefined) {
          aliasTypes.set(className, compositeTypeText(classDetails.value.aliasType));
        }
      }
      const display: MemberDisplay = formatMember(member, writable, delegateTypes, aliasTypes);
      const isDetailedMethod: boolean = /^[A-Za-z_][A-Za-z0-9_]*\s*\(/u.test(member.trim());
      if (isDetailedMethod) display.text = `\u{26A1}${display.text}`;
      return display;
    }
    function classHeaderText(name: string, width: number, state?: string): string {
      const details: Result<ClassDetailsT, Error> = Model.current.tryGetModel(name);
      const delegate: boolean = state === 'delegate' || details.isOk() && details.value.state === 'delegate';
      const union: boolean = state === 'union' || details.isOk() && details.value.state === 'union';
      const module: boolean = state === 'module' || details.isOk() && details.value.state === 'module';
      if (union) return `\u{1F500}${fitText(name, width - 22, 'bold 17px Arial')}`;
      if (module) return `\u{1F381}${fitText(name, width - 28, 'bold 17px Arial')}`;
      return delegate ? `${fitText(name, width - 22, 'bold 17px Arial')}⚡` : fitText(name, width, 'bold 17px Arial');
    }
    const members: MemberDisplay[] = diagram.members.map((member: string) : MemberDisplay => formatClassMember(member, diagram.title));
    let sourceWidth: number = 200;
    if (diagram.state === 'module') sourceWidth = 300;
    else if (members.length === 0) sourceWidth = 150;
    function unionPanelRows(panels: readonly { type: string; aliasExpansion?: string }[]): string[] {
      const rows: string[] = [];
      for (const [index, panel] of panels.entries()) {
        rows.push(fitText(panel.type, 160, '13px monospace'));
        if (panel.aliasExpansion) rows.push(fitText(panel.aliasExpansion, 160, '13px monospace'));
        if (index + 1 < panels.length) rows.push('\u2500'.repeat(22));
      }
      return rows;
    }
    const rows: string[] = diagram.state === 'union' && diagram.unionPanels ? unionPanelRows(diagram.unionPanels) : members.flatMap((member: MemberDisplay) : string | readonly string[] => [
      fitMemberText(member.text, sourceWidth, diagram.state === 'module'),
      ...(member.aliasExpansion ? [fitText(member.aliasExpansion, 160, '13px monospace')] : []),
    ]);
    const annotations: ClassBoxAnnotation[] = memberAnnotations(members, diagram.memberStatuses, 0, sourceWidth, diagram.state === 'module');
    const height: number = Math.max(70, 54 + rows.length * 18);
    const sourceHasHeader: boolean = rows.length > 0 || diagram.state === 'module';
    const source: dia.Element = sourceHasHeader ? new shapes.standard.HeaderedRectangle() : new shapes.standard.Rectangle();
    source.position(50, graphTopPadding); source.resize(sourceWidth, sourceHasHeader ? height : 30);
    if (!sourceHasHeader) source.attr({
      body: { fill: '#e8efff', stroke: '#b5c2d3', strokeWidth: 1.5 },
      label: {
        text: classHeaderText(diagram.title, 130, diagram.state),
        fill: '#233f73',
        fontFamily: 'Arial',
        fontSize: 17,
        fontWeight: 'bold',
        ...(diagram.state === 'module' ? { textAnchor: 'start', x: 0.5 } : {}) },
    });
    else source.attr({
      body: { fill: '#fff', stroke: '#b5c2d3', strokeWidth: 1.5 },
      header: { fill: '#e8efff', stroke: '#b5c2d3', height: 30 },
      headerText: {
        text: classHeaderText(diagram.title, 180, diagram.state),
        fill: '#233f73',
        fontFamily: 'Arial',
        fontSize: 17,
        fontWeight: 'bold',
        ...(diagram.state === 'module' ? { textAnchor: 'start', x: 0.5 } : {}),
        y: 15 },
      bodyText: {
        text: rows.join('\n'),
        annotations,
        fill: '#24324b',
        fontFamily: 'monospace',
        fontSize: 13,
        textAnchor: 'start',
        x: diagram.state === 'module' ? 30 : 38,
        y: 42,
        textVerticalAnchor: 'top' } });
    source.addTo(graph);
    const classes: Diagram[] = [diagram, ...(diagram.classes ?? [])];
    const nodeNames: Set<string> = new Set<string>();
    const addRelationTarget = (relation: Relation): void => {
      graphClassTargets(relation.target, new Set<string>(), !componentFilterActive).forEach((target: string) => nodeNames.add(target));
    };
    const addInheritanceTarget = (item: Diagram): void => {
      if (item.extends) graphClassTargets(item.extends, new Set<string>(), !componentFilterActive).forEach((target: string) => nodeNames.add(target));
    };
    diagram.targets.forEach(addRelationTarget);
    (diagram.classes ?? []).forEach((item: Diagram) => { item.targets.forEach(addRelationTarget); });
    classes.forEach(addInheritanceTarget);
    for (const className of Model.current.getClassNames()) {
      if (className === diagram.title) continue;
      const classModel: Result<ClassDetailsT, Error> = Model.current.tryGetModel(className);
      if (!classModel.isOk() || classModel.value.state === 'deleted') continue;
      if (classModel.value.state === 'alias') {
        if (classModel.value.aliasType !== undefined) graphTypeIdentifiers(classModel.value.aliasType).forEach((target: string) => graphClassTargets(target, new Set<string>(), !componentFilterActive).forEach((resolved: string) => nodeNames.add(resolved)));
        continue;
      }
      if (classModel.value.state !== 'partial' || partialRetention === 'retain') nodeNames.add(className);
    }
    const nodes: Map<string, dia.Element> = new Map<string, dia.Element>();
    let memberOffset: number = diagram.members.length;
    const diagramClasses: readonly Diagram[] = diagram.classes ?? [];
    for (const [index, item] of diagramClasses.entries()) {
      if (item.state === 'alias') {
        const alias: Result<ClassDetailsT, Error> = Model.current.tryGetModel(item.title);
        if (alias.isOk() && alias.value.aliasType !== undefined) graphTypeIdentifiers(alias.value.aliasType).forEach((target: string) => graphClassTargets(target, new Set<string>(), !componentFilterActive).forEach((resolved: string) => nodeNames.add(resolved)));
        continue;
      }
      if (item.members.length === 0 && item.state !== 'union' && item.state !== 'module') { nodeNames.add(item.title); continue; }
      nodeNames.delete(item.title);
      const full: shapes.standard.HeaderedRectangle = new shapes.standard.HeaderedRectangle();
      const itemWidth: number = item.state === 'module' ? 300 : 200;
      const entries: MemberDisplay[] = item.members.map((member: string) : MemberDisplay => formatClassMember(member, item.title));
      const rows: string[] = item.state === 'union' && item.unionPanels ? unionPanelRows(item.unionPanels) : entries.flatMap((entry: MemberDisplay) : string | readonly string[] => [
        fitMemberText(entry.text, itemWidth, item.state === 'module'),
        ...(entry.aliasExpansion ? [fitText(entry.aliasExpansion, 160, '13px monospace')] : []),
      ]);
      const annotations: ClassBoxAnnotation[] = memberAnnotations(entries, item.memberStatuses, memberOffset, itemWidth, item.state === 'module');
      memberOffset += entries.length;
      full.position(400 + (index % 2) * 250, graphTopPadding + Math.floor(index / 2) * 200); full.resize(itemWidth, Math.max(70, 54 + rows.length * 18));
      full.attr({
        body: { fill: '#fff', stroke: '#b5c2d3', strokeWidth: 1.5 },
        header: { fill: '#e8efff', stroke: '#b5c2d3', height: 30 },
        headerText: {
          text: classHeaderText(item.title, 180, item.state),
          fill: '#233f73',
          fontFamily: 'Arial',
          fontSize: 17,
          fontWeight: 'bold',
          ...(item.state === 'module' ? { textAnchor: 'start', x: 0.5 } : {}),
          y: 15 },
        bodyText: {
          text: rows.join('\n'),
          annotations,
          fill: '#24324b',
          fontFamily: 'monospace',
          fontSize: 13,
          textAnchor: 'start',
          x: item.state === 'module' ? 30 : 38,
          y: 42,
          textVerticalAnchor: 'top' } });
      full.addTo(graph); nodes.set(item.title, full);
    }
    nodeNames.delete(diagram.title);
    const nodeNameList: readonly string[] = Array.from(nodeNames);
    for (const [index, name] of nodeNameList.entries()) {
      const target: shapes.standard.Rectangle = new shapes.standard.Rectangle();
      target.position((diagram.classes?.length ?? 0) > 1 ? 50 : 400, 350 + index * 120); target.resize(150, 30);
      target.attr({
        body: { fill: '#e8efff', stroke: '#b5c2d3', strokeWidth: 1.5 },
        label: {
          text: classHeaderText(name, 130),
          fill: '#233f73',
          fontFamily: 'Arial',
          fontSize: 17,
          fontWeight: 'bold' } }); target.addTo(graph);
      nodes.set(name, target);
    }
    nodes.set(diagram.title, source);
    for (const [name, node] of nodes.entries()) {
      const element: SVGElement = paper.findViewByModel(node).el as SVGElement;
      element.setAttribute('data-class-name', name);
      const outerBorder: SVGRectElement = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      outerBorder.setAttribute('x', '-5');
      outerBorder.setAttribute('y', '-5');
      outerBorder.setAttribute('width', String(node.size().width + 10));
      outerBorder.setAttribute('height', String(node.size().height + 10));
      outerBorder.setAttribute('fill', 'none');
      outerBorder.setAttribute('stroke', 'transparent');
      outerBorder.setAttribute('stroke-width', '1');
      outerBorder.setAttribute('pointer-events', 'none');
      outerBorder.setAttribute('data-class-outer-border', '');
      element.insertBefore(outerBorder, element.firstChild);
      if (!visible.includes(name)) continue;
      const badge: SVGGElement = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      badge.setAttribute('data-eye-badge', '');
      badge.setAttribute('transform', 'translate(-10,-10)');
      const circle: SVGCircleElement = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', '10'); circle.setAttribute('cy', '10'); circle.setAttribute('r', '10'); circle.setAttribute('fill', '#a7c7ff');
      const icon: SVGForeignObjectElement = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
      icon.setAttribute('x', '1'); icon.setAttribute('y', '1'); icon.setAttribute('width', '18'); icon.setAttribute('height', '18');
      const label: HTMLDivElement = document.createElement('div'); label.textContent = '👁'; label.style.fontSize = '13px'; label.style.textAlign = 'center';
      icon.appendChild(label); badge.appendChild(circle); badge.appendChild(icon); element.appendChild(badge);
    }
    const connectedNames: Set<string> = new Set<string>();
    for (const owner of classes) {
      for (const relation of owner.targets) {
      const ownerNode: dia.Element | undefined = nodes.get(owner.title);
      if (!ownerNode) continue;
      const targetNames: string[] = graphClassTargets(relation.target, new Set<string>(), !componentFilterActive);
      const targets: dia.Element[] = targetNames.flatMap((name: string) : dia.Element | readonly dia.Element[] => {
        const target: dia.Element | undefined = nodes.get(name);
        return target ? [target] : [];
      });
      if (targets.length === 0) continue;
      connectedNames.add(owner.title);
      targetNames.forEach((name: string) => connectedNames.add(name));
      for (const [targetIndex, target] of targets.entries()) {
        // UNTRUST-ALLOW-NULLISH: A component-filtered target list can be shorter than the original relations; retain the relation name for a missing indexed target.
        const targetName: string = targetNames.filter((name: string) : boolean => nodes.get(name) !== undefined).at(targetIndex) ?? relation.target;
        const link: shapes.standard.Link = new shapes.standard.Link();
        link.connector('straight');
      link.source(ownerNode); link.target(target); link.attr({
        line: {
          stroke: '#7488a5',
          strokeWidth: 2,
          strokeDasharray: relation.kind === 'UNK' ? '5 4' : 'none',
          sourceMarker: {
            type: 'path',
            d: relation.kind === 'OWNS' ? 'M 0 0 L 10 -6 L 20 0 L 10 6 Z' : '',
            fill: relation.kind === 'OWNS' ? '#233f73' : 'none',
            stroke: '#233f73' },
          targetMarker: {
            type: 'path',
            d: relation.kind === 'REF' ? 'M 10 -5 0 0 10 5' : '',
            fill: 'none',
            stroke: '#233f73' } } });
      const labels: dia.Link.Label[] = [];
      if (relation.name) labels.push({
        position: {
          distance: 0.7,
          offset: -14,
          args: { keepGradient: true, ensureLegibility: true },
        },
        attrs: {
          text: { text: relation.name, fontSize: 13, fill: '#233f73' } } });
      if (relation.multiplicity === 'many') labels.push({
        position: { distance: 0.88, offset: -12 },
        attrs: { text: { text: '*', fontSize: 20, fill: '#233f73' } } });
      link.labels(labels); link.addTo(graph); link.toBack();
      const linkElement: SVGElement = paper.findViewByModel(link).el;
      linkElement.setAttribute('data-source-class', owner.title);
      linkElement.setAttribute('data-target-class', targetName);
      connectorElements.push(linkElement);
      connectorRoutes.push({ link, sourceName: owner.title, targetName });
      }
      }
    }
    for (const owner of classes) {
      if (!owner.extends) continue;
      const ownerNode: dia.Element | undefined = nodes.get(owner.title);
      if (!ownerNode) continue;
      const targetNames: string[] = graphClassTargets(owner.extends, new Set<string>(), !componentFilterActive);
      const targets: dia.Element[] = targetNames.flatMap((name: string): dia.Element | readonly dia.Element[] => {
        const target: dia.Element | undefined = nodes.get(name);
        return target ? [target] : [];
      });
      if (targets.length === 0) continue;
      connectedNames.add(owner.title);
      targetNames.forEach((name: string) => connectedNames.add(name));
      for (const [targetIndex, target] of targets.entries()) {
        const targetName: string = targetNames.filter((name: string): boolean => nodes.get(name) !== undefined).at(targetIndex) ?? owner.extends;
        const link: shapes.standard.Link = new shapes.standard.Link();
        link.connector('straight');
        link.source(ownerNode);
        link.target(target);
        link.attr({
          line: {
            stroke: '#7488a5',
            strokeWidth: 2,
            sourceMarker: { type: 'path', d: '', fill: 'none', stroke: '#233f73' },
            targetMarker: {
              type: 'path',
              d: 'M 14 -7 0 0 14 7 Z',
              fill: '#fff',
              stroke: '#233f73',
            },
          },
        });
        link.labels([]);
        link.addTo(graph);
        link.toBack();
        const linkElement: SVGElement = paper.findViewByModel(link).el;
        linkElement.setAttribute('data-source-class', owner.title);
        linkElement.setAttribute('data-target-class', targetName);
        connectorElements.push(linkElement);
        connectorRoutes.push({ link, sourceName: owner.title, targetName });
      }
    }
    for (const [className, node] of nodes.entries()) {
      const element: SVGElement = paper.findViewByModel(node).el;
      const onMouseEnter = (): void => {
        setConnectorHoverState(connectorElements, className, true);
      };
      const onMouseLeave = (): void => {
        setConnectorHoverState(connectorElements, className, false);
      };
      element.addEventListener('mouseenter', onMouseEnter);
      element.addEventListener('mouseleave', onMouseLeave);
      connectorHoverBindings.push({ element, onMouseEnter, onMouseLeave });
    }
    const connectedNodeMap: Map<string, dia.Element> = new Map<string, dia.Element>(
      Array.from(nodes.entries()).filter(([name]): boolean => connectedNames.has(name)),
    );
    const connectedNodes: dia.Element[] = breadthFirstConnectedBoxes(connectedNodeMap, connectorRoutes, diagram.title);
    const standaloneEntries: [string, dia.Element][] = Array.from(nodes.entries())
      .filter(([name]): boolean => !connectedNames.has(name));
    const standaloneBehaviorNodes: dia.Element[] = standaloneEntries
      .filter(([name]): boolean => {
        const details: Result<ClassDetailsT, Error> = Model.current.tryGetModel(name);
        return details.isOk() && details.value.state !== 'partial' && !classIsPlainData(details.value);
      })
      .map(([, node]: [string, dia.Element]): dia.Element => node);
    const standaloneDataNodes: dia.Element[] = standaloneEntries
      .filter(([name]): boolean => {
        const details: Result<ClassDetailsT, Error> = Model.current.tryGetModel(name);
        return !details.isOk() || details.value.state === 'partial' || classIsPlainData(details.value);
      })
      .map(([, node]: [string, dia.Element]): dia.Element => node);
    const connectedBottom: number = packGraphBoxes(connectedNodes, graphTopPadding, 32, 72, graphWidth);
    const standaloneBehaviorTop: number = connectedNodes.length > 0 ? connectedBottom + 72 : graphTopPadding;
    const standaloneBehaviorBottom: number = packGraphBoxes(standaloneBehaviorNodes, standaloneBehaviorTop, 16, 48, graphWidth);
    let standaloneDataTop: number = graphTopPadding;
    if (standaloneBehaviorNodes.length > 0) standaloneDataTop = standaloneBehaviorBottom + 72;
    else if (connectedNodes.length > 0) standaloneDataTop = connectedBottom + 72;
    packGraphBoxes(standaloneDataNodes, standaloneDataTop, 16, 48, graphWidth);
    distributeConnectorPorts(connectorRoutes, nodes);
    const previousRoutePoints: dia.Point[][] = [];
    for (const route of connectorRoutes) {
      const source: dia.Element | undefined = nodes.get(route.sourceName);
      const target: dia.Element | undefined = nodes.get(route.targetName);
      if (source && target) {
        const sourceEnd: dia.Link.EndJSON = route.link.source();
        const targetEnd: dia.Link.EndJSON = route.link.target();
        const sourcePoint: dia.Point = { x: sourceEnd.x ?? 0, y: sourceEnd.y ?? 0 };
        const targetPoint: dia.Point = { x: targetEnd.x ?? 0, y: targetEnd.y ?? 0 };
        const sourceSide: ConnectorSideT = verticalSideToward(source, target);
        const targetSide: ConnectorSideT = oppositeSide(sourceSide);
        const sourceLead: dia.Point = connectorLeadPoint(sourceSide, sourcePoint);
        const targetLead: dia.Point = connectorLeadPoint(targetSide, targetPoint);
        const routePoints: dia.Point[] = orthogonalRoutePoints(sourceLead, targetLead, route.sourceName, route.targetName, nodes, graphTopPadding + 24, previousRoutePoints);
        previousRoutePoints.push(routePoints);
        route.link.vertices(routePoints);
        route.link.router('normal');
        routingFallbacks.set(route.link, false);
      }
    }
    // Labels have explicit top clearance, so connector routing does not move classboxes after placement.
    for (const route of connectorRoutes) {
      (paper.findViewByModel(route.link) as dia.LinkView).update();
    }
    const classContentBottom: number = Math.max(graphTopPadding, ...Array.from(nodes.values())
      .map((node: dia.Element) : number => node.position().y + node.size().height));
    paper.setDimensions(graphWidth, Math.max(canvasHost.clientHeight, classContentBottom + window.innerHeight * 0.01));
    installRoutingDiagnostics(connectorRoutes, nodes, paper, surface, Math.max(canvasHost.clientHeight, classContentBottom + window.innerHeight * 0.01), routingFallbacks);
    canvasHost.scrollLeft = graphScroll.current.left;
    canvasHost.scrollTop = graphScroll.current.top;
    if (focusRequest.revision > lastFocusedRevision.current) {
      lastFocusedRevision.current = focusRequest.revision;
      const target: Element | undefined = Array.from(canvasHost.querySelectorAll('[data-class-name]')).find((element: Element) : unknown => element.getAttribute('data-class-name') === focusRequest.className);
      if (target) {
        const hostBounds: DOMRect = canvasHost.getBoundingClientRect();
        const targetBounds: DOMRect = target.getBoundingClientRect();
        const maxLeft: number = Math.max(0, canvasHost.scrollWidth - canvasHost.clientWidth);
        const maxTop: number = Math.max(0, canvasHost.scrollHeight - canvasHost.clientHeight);
        const desiredLeft: number = canvasHost.scrollLeft + targetBounds.left - hostBounds.left + targetBounds.width / 2 - canvasHost.clientWidth / 2;
        const desiredTop: number = canvasHost.scrollTop + targetBounds.top - hostBounds.top + targetBounds.height / 2 - canvasHost.clientHeight / 2;
        canvasHost.scrollLeft = Math.max(0, Math.min(desiredLeft, maxLeft));
        canvasHost.scrollTop = Math.max(0, Math.min(desiredTop, maxTop));
      }
    }
    return function removeDiagram(): void {
      graphScroll.current = { left: canvasHost.scrollLeft, top: canvasHost.scrollTop };
      for (const binding of connectorHoverBindings) {
        const element: SVGElement = binding.element;
        const onMouseEnter: EventListener = binding.onMouseEnter;
        const onMouseLeave: EventListener = binding.onMouseLeave;
        element.removeEventListener('mouseenter', onMouseEnter);
        element.removeEventListener('mouseleave', onMouseLeave);
      }
      paper.remove();
      surface.remove();
    };
  }, [diagram, componentFilterActive, partialRetention, visible, focusRequest]);
  function showTooltip(target: EventTarget, container: HTMLElement, pointerX?: number, pointerY?: number): void {
    if (!(target instanceof Element)) return;
    // UNTRUST-ALLOW-NULLISH: Element.closest returns null for pointer events outside a class heading; only an existing heading can show class source information.
    const classNameElement: Element | null = target.closest('text[joint-selector="headerText"], text[joint-selector="label"]');
    if (classNameElement) {
      const name: string = classNameElement.closest('[data-class-name]')?.getAttribute('data-class-name') ?? '';
      const details: Result<ClassDetailsT, Error> = Model.current.tryGetModel(name);
      const sourceFile: string = details.isOk() && details.value.sourceFile instanceof Filepath ? details.value.sourceFile.exposeUnchecked() : '';
      const modifiedAt: string = details.isOk() && details.value.modifiedAt instanceof IsoDateTime ? details.value.modifiedAt.exposeUnchecked() : '';
      const bounds: DOMRect = classNameElement.getBoundingClientRect();
      const parent: DOMRect = container.getBoundingClientRect();
      const anchorX: number = (pointerX ?? bounds.left + bounds.width / 2) - parent.left;
      const anchorY: number = (pointerY ?? bounds.top + bounds.height / 2) - parent.top;
      const showCode: boolean = showActualCode;
      const cachedCode: string | undefined = actualCodeCache.get(name);
      setTooltip({ visible: false });
      setClassTooltip({
        visible: true,
        name,
        sourceFile,
        modifiedAt,
        sourceCodeState: sourceCodeState(showCode, cachedCode, sourceFile),
        sourceCode: cachedCode ?? '',
        modelJson: classModelJson(name),
        left: anchorX + 12,
        top: anchorY + 12,
        anchorX,
        anchorY,
      });
      if (showCode && sourceFile && !cachedCode && !actualCodeRequests.current.has(name)) {
        actualCodeRequests.current.add(name);
        onGetActualCode(name, sourceFile).then(function cacheActualCode(code: string): void {
          actualCodeRequests.current.delete(name);
          setActualCodeCache(function updateActualCodeCache(current: ReadonlyMap<string, string>): ReadonlyMap<string, string> { return new Map<string, string>(current).set(name, code); });
          setClassTooltip(function updateLoadedCodeTooltip(current: ClassTooltipStateT): ClassTooltipStateT { return current.visible && current.name === name ? {
            visible: true,
            name: current.name,
            sourceFile: current.sourceFile,
            modifiedAt: current.modifiedAt,
            sourceCodeState: 'loaded',
            sourceCode: code,
            modelJson: current.modelJson,
            left: current.left,
            top: current.top,
            anchorX: current.anchorX,
            anchorY: current.anchorY,
          } : current; });
        }).catch(function reportActualCodeFailure(error: unknown): void {
          console.warn(`Could not retrieve source code for ${name}.`, error);
          actualCodeRequests.current.delete(name);
          setClassTooltip(function updateUnavailableCodeTooltip(current: ClassTooltipStateT): ClassTooltipStateT { return current.visible && current.name === name ? {
            visible: true,
            name: current.name,
            sourceFile: current.sourceFile,
            modifiedAt: current.modifiedAt,
            sourceCodeState: 'unavailable',
            sourceCode: '',
            modelJson: current.modelJson,
            left: current.left,
            top: current.top,
            anchorX: current.anchorX,
            anchorY: current.anchorY,
          } : current; });
        });
      }
      return;
    }
    // UNTRUST-ALLOW-NULLISH: The browser closest method returns null when the event did not originate from a method row; the next guard discards such events.
    const element: Element | null = target.closest('[data-method-index]');
    if (!element) return;
    const rawIndex: string = element.getAttribute('data-method-index') ?? '';
    if (!/^\d+$/.test(rawIndex)) return;
    const index: number = Number(rawIndex);
    const bounds: DOMRect = element.getBoundingClientRect();
    const parent: DOMRect = container.getBoundingClientRect();
    setClassTooltip({ visible: false });
    setTooltip({
      visible: true,
      index,
      left: Math.max(8, Math.min(bounds.right - parent.left + 14, parent.width - 288)),
      top: Math.max(8, bounds.bottom - parent.top + 6),
      anchorTop: bounds.top - parent.top });
  }
  useLayoutEffect(function positionClassTooltipNearPointer(): void {
    // UNTRUST-ALLOW-NULLISH: Conditional tooltip rendering leaves this DOM ref empty before mount and after dismissal; the guard handles both lifecycle states.
    const tooltipElement: HTMLDivElement | null = classTooltipRef.current;
    if (!classTooltip.visible || !tooltipElement || !tooltipElement.parentElement) return;
    const container: HTMLElement = tooltipElement.parentElement;
    const containerBounds: DOMRect = container.getBoundingClientRect();
    const tooltipBounds: DOMRect = tooltipElement.getBoundingClientRect();
    const maxLeft: number = Math.max(8, Math.min(container.clientWidth - tooltipBounds.width - 8, window.innerWidth - containerBounds.left - tooltipBounds.width - 8));
    const maxTop: number = Math.max(8, Math.min(container.clientHeight - tooltipBounds.height - 8, window.innerHeight - containerBounds.top - tooltipBounds.height - 8));
    let left: number = classTooltip.anchorX + 12;
    let top: number = classTooltip.anchorY + 12;
    if (left > maxLeft) left = classTooltip.anchorX - tooltipBounds.width - 12;
    if (top > maxTop) top = classTooltip.anchorY - tooltipBounds.height - 12;
    tooltipElement.style.left = `${Math.max(8, Math.min(left, maxLeft))}px`;
    tooltipElement.style.top = `${Math.max(8, Math.min(top, maxTop))}px`;
  }, [classTooltip]);
  function startActualCodeScrollbarDrag(event: React.MouseEvent<HTMLElement>): void {
    const element: HTMLElement = event.currentTarget;
    const bounds: DOMRect = element.getBoundingClientRect();
    if (event.clientX < bounds.right - 16 || element.scrollHeight <= element.clientHeight) return;
    const thumbHeight: number = element.clientHeight * element.clientHeight / element.scrollHeight;
    const thumbRange: number = element.clientHeight - thumbHeight;
    if (thumbRange <= 0) return;
    actualCodeScrollbarDrag.current = {
      element,
      startY: event.clientY,
      startScrollTop: element.scrollTop,
      scrollRange: element.scrollHeight - element.clientHeight,
      thumbRange,
    };
    event.preventDefault();
  }
  function handleCanvasMouseOver(event: React.MouseEvent<HTMLDivElement>): void {
    showTooltip(event.target, event.currentTarget, event.clientX, event.clientY);
  }
  function handleCanvasMouseOut(event: React.MouseEvent<HTMLDivElement>): void {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    // UNTRUST-ALLOW-NULLISH: The tooltip is not mounted while hidden; checking for a rendered tooltip before measuring is required for the pointer boundary behavior.
    const tooltip: Element | null = event.currentTarget.querySelector('[role="tooltip"]');
    if (tooltip) {
      const bounds: DOMRect = tooltip.getBoundingClientRect();
      if (event.clientX >= bounds.left && event.clientX <= bounds.right && event.clientY >= bounds.top && event.clientY <= bounds.bottom) return;
    }
    setTooltip({ visible: false });
    setClassTooltip({ visible: false });
  }
  function handleCanvasFocus(event: React.FocusEvent<HTMLDivElement>): void {
    showTooltip(event.target, event.currentTarget);
  }
  function handleCanvasBlur(event: React.FocusEvent<HTMLDivElement>): void {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    setTooltip({ visible: false });
    setClassTooltip({ visible: false });
  }
  const allMembers: string[] = [...diagram.members, ...(diagram.classes ?? []).flatMap((item: Diagram) : string | readonly string[] => item.members)];
  const delegateTypes: string[] = Model.current.getClassNames().filter((className: string) : unknown => {
    const details: Result<ClassDetailsT, Error> = Model.current.tryGetModel(className);
    return details.isOk() && details.value.state === 'delegate';
  });
  const aliasTypes: Map<string, string> = new Map<string, string>();
  Model.current.getClassNames().forEach((className: string) => {
    const details: Result<ClassDetailsT, Error> = Model.current.tryGetModel(className);
    if (details.isOk() && details.value.state === 'alias' && details.value.aliasType !== undefined) aliasTypes.set(className, compositeTypeText(details.value.aliasType));
  });
  const member: MemberDisplay = tooltip.visible ? (allMembers.map((item: string) : MemberDisplay => formatMember(item, [], delegateTypes, aliasTypes)).at(tooltip.index) ?? { text: '', tooltip: '' }) : { text: '', tooltip: '' };
  const clickTimer: React.RefObject<number> = useRef<number>(0);
  // UNTRUST-ALLOW-NULLISH: The context menu element does not exist while the menu is closed or before mount; outside-click handling checks this ref before inspecting containment.
  const contextMenuElement: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
  // UNTRUST-ALLOW-NULLISH: No context-menu trigger exists until a classbox receives a context-menu event; null is the explicit empty DOM reference checked before positioning a menu.
  const contextMenuTriggerElement: React.RefObject<Element | null> = useRef<Element>(null);
  const contextMenuIsOpen: React.RefObject<boolean> = useRef<boolean>(false);
  const suppressCanvasClick: React.RefObject<boolean> = useRef<boolean>(false);
  useEffect(function clearPendingCanvasClickOnUnmount(): EffectCleanupT {
    return function clearPendingClickTimer(): void { window.clearTimeout(clickTimer.current); };
  }, []);
  useEffect(function installCanvasEscapeListener(): EffectCleanupT | void {
    if (contextMenu.status !== 'open') return;
    function closeOnEscape(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        contextMenuIsOpen.current = false;
        setContextMenu({ status: 'closed' });
      }
    }
    window.addEventListener('keydown', closeOnEscape);
    return function removeCanvasEscapeListener(): void { window.removeEventListener('keydown', closeOnEscape); };
  }, [contextMenu.status]);
  useEffect(function installCanvasPointerLeaveListener(): EffectCleanupT | void {
    if (contextMenu.status !== 'open') return;
    function closeWhenPointerLeavesMenuRegions(event: PointerEvent): void {
      const pointerInTrigger: boolean = pointerIsInsideElement(contextMenuTriggerElement.current, event.clientX, event.clientY);
      const pointerInMenu: boolean = pointerIsInsideElement(contextMenuElement.current, event.clientX, event.clientY);
      if (pointerInTrigger || pointerInMenu) return;
      contextMenuIsOpen.current = false;
      setContextMenu({ status: 'closed' });
    }
    window.addEventListener('pointermove', closeWhenPointerLeavesMenuRegions);
    return function removeCanvasPointerLeaveListener(): void { window.removeEventListener('pointermove', closeWhenPointerLeavesMenuRegions); };
  }, [contextMenu.status]);
  useEffect(function installCanvasOutsideClickListener(): EffectCleanupT | void {
    if (contextMenu.status !== 'open') return;
    function closeOnOutsideClick(event: MouseEvent): void {
      // UNTRUST-ALLOW-NULLISH: A detached DOM event may have no target; representing that browser boundary explicitly lets the menu containment guard remain safe.
      const target: EventTarget | null = event.target;
      if (!contextMenuIsOpen.current || (target instanceof Node && contextMenuElement.current?.contains(target))) return;
      event.stopPropagation();
      suppressCanvasClick.current = true;
      contextMenuIsOpen.current = false;
      setContextMenu({ status: 'closed' });
    }
    window.addEventListener('click', closeOnOutsideClick, true);
    return function removeCanvasOutsideClickListener(): void { window.removeEventListener('click', closeOnOutsideClick, true); };
  }, [contextMenu.status]);
  function selectedClass(target: EventTarget): string {
    if (!(target instanceof Element)) return '';
    return target.closest('[data-class-name]')?.getAttribute('data-class-name') ?? '';
  }
  function handleCanvasClick(event: React.MouseEvent<HTMLDivElement>): void {
    if (suppressCanvasClick.current) {
      suppressCanvasClick.current = false;
      return;
    }
    if (contextMenuIsOpen.current) {
      contextMenuIsOpen.current = false;
      setContextMenu({ status: 'closed' });
      return;
    }
    const name: string = selectedClass(event.target);
    if (!name) return;
    if (event.detail > 1) {
      window.clearTimeout(clickTimer.current);
      return;
    }
    window.clearTimeout(clickTimer.current);
    clickTimer.current = scheduleClick(() => onSelect(name, false));
  }
  function handleCanvasClickCapture(event: React.MouseEvent<HTMLDivElement>): void {
    if (!contextMenuIsOpen.current) return;
    if (event.target instanceof Node && contextMenuElement.current?.contains(event.target)) return;
    event.stopPropagation();
    suppressCanvasClick.current = true;
    contextMenuIsOpen.current = false;
    setContextMenu({ status: 'closed' });
  }
  function handleCanvasContextMenu(event: React.MouseEvent<HTMLDivElement>): void {
    const name: string = selectedClass(event.target);
    if (!name) return;
    event.preventDefault();
    contextMenuIsOpen.current = true;
    // UNTRUST-ALLOW-NULLISH: Right-clicks can occur outside a member row; this absent match intentionally suppresses member-specific context menu actions.
    const target: Element | null = event.target instanceof Element ? event.target.closest('[data-method-index]') : null;
    const memberTooltip: string | undefined = target?.getAttribute('data-method-tooltip') ?? undefined;
    // UNTRUST-ALLOW-NULLISH: Event targets may be outside a rendered JointJS class element; a missing closest match means this click cannot select a class context action.
    const classBox: Element | null = event.target instanceof Element ? event.target.closest('[data-class-name]') : null;
    // UNTRUST-ALLOW-NULLISH: SVG text and header hit testing uses closest, which returns null for clicks that land elsewhere inside the canvas container.
    const nameBarTarget: Element | null = event.target instanceof Element ? event.target.closest('text[joint-selector="headerText"], text[joint-selector="label"], rect[joint-selector="header"]') : null;
    // UNTRUST-ALLOW-NULLISH: Plain rectangle classes use the body rectangle as their full name bar; missing SVG targets must not enable name-specific actions.
    let plainClassBodyTarget: Element | null = null;
    if (classBox?.classList.contains('joint-type-standard-rectangle') && event.target instanceof Element) plainClassBodyTarget = event.target.closest('rect[joint-selector="body"]');
// UNTRUST-ALLOW-NULLISH: This null sentinel marks unavailable or inapplicable metadata in the parsed model, preserving the distinction between absent data and a valid value that happens to be empty.
    const headerArea: Element | null = nameBarTarget ? classBox?.querySelector('rect[joint-selector="header"]') ?? nameBarTarget : null;
    contextMenuTriggerElement.current = target ?? headerArea ?? plainClassBodyTarget ?? classBox;
    setContextMenu({
      status: 'open',
      className: name,
      x: event.clientX,
      y: event.clientY,
      ...(memberTooltip ? { memberTooltip } : {}),
      ...(nameBarTarget || plainClassBodyTarget ? { showActualCode: 'shown' } : {}),
    });
  }
  function handleCanvasDoubleClick(event: React.MouseEvent<HTMLDivElement>): void {
    window.clearTimeout(clickTimer.current);
    const name: string = selectedClass(event.target);
    if (name) onSelect(name, true);
  }
  return <div
    className="canvas-shell"
    onClickCapture={handleCanvasClickCapture}
    onClick={handleCanvasClick}
    onContextMenu={handleCanvasContextMenu}
    onDoubleClick={handleCanvasDoubleClick}
    onMouseOver={handleCanvasMouseOver}
    onMouseOut={handleCanvasMouseOut}
    onFocus={handleCanvasFocus}
    onBlur={handleCanvasBlur}
  >
    <div className="canvas" role="img" aria-label={`Diagram of ${diagram.title} with ${diagram.targets.map((relation: Relation) : string => relation.target).join(', ')}`} ref={host} />
    {tooltip.visible && member && <MethodTooltip member={member} left={tooltip.left} top={tooltip.top} anchorTop={tooltip.anchorTop} />}
    {classTooltip.visible && <ClassTooltipView tooltip={classTooltip} tooltipRef={classTooltipRef} onActualCodeMouseDown={startActualCodeScrollbarDrag} showModelJson={showModelJson} />}
    {contextMenu.status === 'open' && <div ref={contextMenuElement} className="class-context-menu" role="menu" aria-label="Class actions" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={(event: React.MouseEvent<HTMLDivElement>) => event.stopPropagation()}>
      <button type="button" role="menuitemcheckbox" aria-checked={showModelJson} onClick={() => { setShowModelJson((current: boolean) => !current); setShowActualCode(false); }}><span aria-hidden="true">{showModelJson ? '☑' : '☐'}</span> Show as JSON</button>
      {bridgeConnectionStatus === 'connected' && contextMenu.showActualCode && <button type="button" role="menuitemcheckbox" aria-checked={showActualCode} onClick={() => { setShowActualCode((current: boolean) => !current); setShowModelJson(false); }}><span aria-hidden="true">{showActualCode ? '☑' : '☐'}</span> Show actual code</button>}
      {bridgeConnectionStatus === 'connected' && contextMenu.memberTooltip && <button type="button" role="menuitem" onClick={() => { contextMenuIsOpen.current = false; onAskAbout(contextMenu.className, contextMenu.memberTooltip?.split(/[(:]/)[0]?.trim() ?? ''); setContextMenu({ status: 'closed' }); }}>Ask about...</button>}
      {bridgeConnectionStatus === 'connected' && contextMenu.showActualCode && <button type="button" role="menuitem" onClick={() => { contextMenuIsOpen.current = false; onAskAbout(contextMenu.className, ''); setContextMenu({ status: 'closed' }); }}>Ask about...</button>}
      {bridgeConnectionStatus !== 'connected' && <button type="button" role="menuitem" onClick={() => { contextMenuIsOpen.current = false; onConnect(); setContextMenu({ status: 'closed' }); }}>Connect to VSCode</button>}
      <button type="button" role="menuitem" onClick={() => { contextMenuIsOpen.current = false; onSelect(contextMenu.className, false); setContextMenu({ status: 'closed' }); }}>Show class</button>
      <button type="button" role="menuitem" onClick={() => { contextMenuIsOpen.current = false; onEditChain(contextMenu.className); setContextMenu({ status: 'closed' }); }}>Edit chain</button>
    </div>}
  </div>;
}

function breadthFirstConnectedBoxes(nodes: ReadonlyMap<string, dia.Element>, routes: readonly ConnectorRoute[], firstName: string): dia.Element[] {
  const neighbors: Map<string, Set<string>> = new Map();
  for (const route of routes) {
    if (!nodes.has(route.sourceName) || !nodes.has(route.targetName)) continue;
    if (!neighbors.has(route.sourceName)) neighbors.set(route.sourceName, new Set());
    if (!neighbors.has(route.targetName)) neighbors.set(route.targetName, new Set());
    neighbors.get(route.sourceName)?.add(route.targetName);
    neighbors.get(route.targetName)?.add(route.sourceName);
  }
  const pending: Set<string> = new Set(nodes.keys());
  const ordered: dia.Element[] = [];
  while (pending.size > 0) {
    const root: string = pending.has(firstName) ? firstName : pending.values().next().value as string;
    const queue: string[] = [root];
    pending.delete(root);
    while (queue.length > 0) {
      const current: string | undefined = queue.shift();
      if (!current) continue;
      const box: dia.Element | undefined = nodes.get(current);
      if (box) ordered.push(box);
      for (const neighbor of neighbors.get(current) ?? []) {
        if (!pending.delete(neighbor)) continue;
        queue.push(neighbor);
      }
    }
  }
  return ordered;
}

function installRoutingDiagnostics(routes: readonly ConnectorRoute[], nodes: ReadonlyMap<string, dia.Element>, paper: dia.Paper, surface: HTMLElement, height: number, routingFallbacks: ReadonlyMap<shapes.standard.Link, boolean>): void {
  // UNTRUST-ALLOW-NULLISH: JointJS creates the SVG viewport with its paper, so this group may be absent until initialization and diagnostics should then be skipped.
  const viewport: Element | null = surface.querySelector('.joint-viewport');
  if (!viewport) return;
  const namespace: string = 'http://www.w3.org/2000/svg';
  const overlay: Element = document.createElementNS(namespace, 'g');
  overlay.setAttribute('pointer-events', 'none');
  overlay.setAttribute('data-routing-diagnostics', '');
  viewport.appendChild(overlay);
  function element(name: string, attributes: { [key: string]: string }): Element {
    const item: Element = document.createElementNS(namespace, name);
    for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
    overlay.appendChild(item);
    return item;
  }
  function step(distance: number): number {
    const magnitude: number = Math.abs(distance);
    const count: number = Math.round(magnitude / 10);
    if (magnitude === 0) return 10;
    if (count === 0) return magnitude;
    return magnitude / count;
  }
  function show(route: ConnectorRoute): void {
    overlay.replaceChildren();
    const view: dia.LinkView = paper.findViewByModel(route.link) as dia.LinkView;
    const start: dia.Point = view.sourceAnchor;
    const end: dia.Point = view.targetAnchor;
    let unrestrictedFallback: boolean = false;
    let excludedEndpointsFallback: boolean = false;
    routers.manhattan([], {
      step: 10,
      padding: 10,
      maximumLoops: 10000,
      fallbackRouter: (vertices: dia.Point[]): dia.Point[] => {
        unrestrictedFallback = true;
        return vertices;
      },
    }, view);
    routers.manhattan([], {
      step: 10,
      padding: 10,
      maximumLoops: 10000,
      excludeEnds: ['source', 'target'],
      fallbackRouter: (vertices: dia.Point[]): dia.Point[] => {
        excludedEndpointsFallback = true;
        return vertices;
      },
    }, view);
    console.info('Connector routing diagnostics', {
      source: route.sourceName,
      target: route.targetName,
      currentFallback: routingFallbacks.get(route.link),
      unrestrictedFallback,
      excludedEndpointsFallback,
      sourceAnchor: { x: start.x, y: start.y },
      targetAnchor: { x: end.x, y: end.y },
      sourceBBox: view.sourceBBox.toJSON(),
      targetBBox: view.targetBBox.toJSON(),
    });
    const dx: number = step(end.x - start.x);
    const dy: number = step(end.y - start.y);
    for (let x: number = ((start.x % dx) + dx) % dx; x <= 1100; x += dx) {
      element('line', {
        x1: String(x),
        x2: String(x),
        y1: '0',
        y2: String(height),
        stroke: '#6b8fb4',
        'stroke-opacity': '0.45',
        'stroke-width': '1',
      });
    }
    for (let y: number = ((start.y % dy) + dy) % dy; y <= height; y += dy) {
      element('line', {
        x1: '0',
        x2: '1100',
        y1: String(y),
        y2: String(y),
        stroke: '#6b8fb4',
        'stroke-opacity': '0.45',
        'stroke-width': '1',
      });
    }
    for (const [name, node] of nodes) {
      const box: dia.BBox = node.getBBox();
      element('rect', {
        x: String(box.x - 10),
        y: String(box.y - 10),
        width: String(box.width + 20),
        height: String(box.height + 20),
        fill: 'none',
        stroke: name === route.sourceName || name === route.targetName ? '#e88816' : '#b34b8b',
        'stroke-width': '2',
        'stroke-dasharray': '5 3',
      });
    }
    for (const point of view.route) {
      element('circle', {
        cx: String(point.x),
        cy: String(point.y),
        r: '4',
        fill: '#a020f0',
      });
    }
    for (const point of [start, end]) {
      element('circle', {
        cx: String(point.x),
        cy: String(point.y),
        r: '5',
        fill: '#e02020',
      });
    }
    const text: Element = element('text', {
      x: String(Math.max(5, start.x)),
      y: String(Math.max(16, start.y - 12)),
      fill: '#a00000',
      'font-size': '12',
      'font-weight': 'bold',
      stroke: 'white',
      'stroke-width': '3',
      'paint-order': 'stroke',
    });
    text.textContent = `${route.sourceName} → ${route.targetName}: ${routingFallbacks.get(route.link) ? 'fallback' : 'Manhattan'}, unrestricted ${unrestrictedFallback ? 'fallback' : 'ok'}, exclude ends ${excludedEndpointsFallback ? 'fallback' : 'ok'}, grid ${dx.toFixed(1)} × ${dy.toFixed(1)}px`;
  }
  for (const route of routes) {
    const linkElement: SVGElement = paper.findViewByModel(route.link).el;
    linkElement.addEventListener('mouseenter', () => show(route));
    linkElement.addEventListener('mouseleave', () => overlay.replaceChildren());
  }
}

function connectorCrossesBox(route: ConnectorRoute, nodes: ReadonlyMap<string, dia.Element>, paper: dia.Paper): boolean {
  // UNTRUST-ALLOW-NULLISH: A connector may temporarily lack its SVG path during graph updates; without that node there is no geometry to test for crossings.
  const path: SVGPathElement | null = paper.findViewByModel(route.link).el.querySelector('path[joint-selector="line"]');
  if (!path) return false;
  const length: number = path.getTotalLength();
  for (const [name, node] of nodes) {
    if (name === route.sourceName || name === route.targetName) continue;
    const bounds: dia.BBox = node.getBBox();
    for (let distance: number = 0; distance <= length; distance += 2) {
      const point: DOMPoint = path.getPointAtLength(distance);
      if (point.x > bounds.x && point.x < bounds.x + bounds.width && point.y > bounds.y && point.y < bounds.y + bounds.height) return true;
    }
  }
  return false;
}

function connectorLeadPoint(side: ConnectorSideT, anchor: dia.Point): dia.Point {
  const lead: number = 5;
  if (side === 'left') return { x: anchor.x - lead, y: anchor.y };
  if (side === 'right') return { x: anchor.x + lead, y: anchor.y };
  if (side === 'top') return { x: anchor.x, y: anchor.y - lead };
  return { x: anchor.x, y: anchor.y + lead };
}

function distributeConnectorPorts(routes: readonly ConnectorRoute[], nodes: ReadonlyMap<string, dia.Element>): void {
  const portsByNodeSide: Map<string, ConnectorPort[]> = new Map<string, ConnectorPort[]>();
  for (const route of routes) {
    const source: dia.Element | undefined = nodes.get(route.sourceName);
    const target: dia.Element | undefined = nodes.get(route.targetName);
    if (!source || !target) continue;
    const sourceSide: ConnectorSideT = verticalSideToward(source, target);
    const targetSide: ConnectorSideT = oppositeSide(sourceSide);
    addConnectorPort(portsByNodeSide, {
      route,
      endpoint: 'source',
      nodeName: route.sourceName,
      otherNodeName: route.targetName,
      side: sourceSide,
    });
    addConnectorPort(portsByNodeSide, {
      route,
      endpoint: 'target',
      nodeName: route.targetName,
      otherNodeName: route.sourceName,
      side: targetSide,
    });
  }

  for (const ports of portsByNodeSide.values()) {
    const nodeName: string = ports[0]?.nodeName ?? '';
    const node: dia.Element | undefined = nodes.get(nodeName);
    if (!node) continue;
    const side: ConnectorSideT = ports[0]?.side ?? 'right';
    ports.sort((left: ConnectorPort, right: ConnectorPort) : number => compareConnectorPortOrder(left, right, nodes, side));
    const sideLength: number = side === 'left' || side === 'right' ? node.size().height : node.size().width;
    for (const [index, port] of ports.entries()) {
      const inset: number = sideLength * 0.2;
      const edgeOffset: number = ports.length > 1
        ? -sideLength / 2 + inset + index * ((sideLength - inset * 2) / (ports.length - 1))
        : 0;
      const bounds: dia.BBox = node.getBBox();
      const centerX: number = bounds.x + bounds.width / 2 + (side === 'top' || side === 'bottom' ? edgeOffset : 0);
      const centerY: number = bounds.y + bounds.height / 2 + (side === 'left' || side === 'right' ? edgeOffset : 0);
      let point: dia.Point = { x: bounds.x + bounds.width, y: centerY };
      if (side === 'top') point = { x: centerX, y: bounds.y };
      else if (side === 'bottom') point = { x: centerX, y: bounds.y + bounds.height };
      else if (side === 'left') point = { x: bounds.x, y: centerY };
      if (port.endpoint === 'source') port.route.link.source(point);
      else port.route.link.target(point);
    }
  }
}

interface RoutingObstacle {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

function orthogonalRoutePoints(start: dia.Point, end: dia.Point, sourceName: string, targetName: string, nodes: ReadonlyMap<string, dia.Element>, minimumY: number, previousRoutes: readonly (readonly dia.Point[])[]): dia.Point[] {
  const obstacles: RoutingObstacle[] = [];
  for (const [name, node] of nodes) {
    if (name === sourceName || name === targetName) continue;
    const bounds: dia.BBox = node.getBBox();
    obstacles.push({
      left: bounds.x - 10,
      right: bounds.x + bounds.width + 10,
      top: bounds.y - 10,
      bottom: bounds.y + bounds.height + 10,
    });
  }
  const xLanes: number[] = Array.from(new Set<number>([
    start.x,
    end.x,
    ...obstacles.flatMap((item: RoutingObstacle) : number[] => [item.left - 2, item.right + 2]),
    ...previousRoutes.flatMap((points: readonly dia.Point[]) : number[] => points.flatMap((point: dia.Point) : number[] => [point.x - 8, point.x + 8])),
  ]));
  const yLanes: number[] = Array.from(new Set<number>([
    start.y,
    end.y,
    ...obstacles.flatMap((item: RoutingObstacle) : number[] => [item.top - 2, item.bottom + 2]),
    ...previousRoutes.flatMap((points: readonly dia.Point[]) : number[] => points.flatMap((point: dia.Point) : number[] => [point.y - 8, point.y + 8])),
  ])).filter((lane: number) : boolean => lane >= minimumY);
  const candidates: dia.Point[][] = [
    [start, { x: end.x, y: start.y }, end],
    [start, { x: start.x, y: end.y }, end],
  ];
  for (const lane of xLanes) candidates.push([start, { x: lane, y: start.y }, { x: lane, y: end.y }, end]);
  for (const lane of yLanes) candidates.push([start, { x: start.x, y: lane }, { x: end.x, y: lane }, end]);
  const clearCandidates: dia.Point[][] = [];
  for (const candidate of candidates) {
    const points: dia.Point[] = simplifyOrthogonalRoute(candidate);
    if (!points.every((point: dia.Point) : boolean => point.y >= minimumY)) continue;
    if (!orthogonalRouteIsClear(points, obstacles)) continue;
    clearCandidates.push(points);
  }
  if (previousRoutes.length > 0) {
    const lowestObstacleEdge: number = Math.max(...Array.from(nodes.values()).map((node: dia.Element) : number => node.getBBox().y + node.getBBox().height));
    const separatedLaneY: number = lowestObstacleEdge + 20 + (previousRoutes.length - 1) * 12;
    const separatedRoute: dia.Point[] = simplifyOrthogonalRoute([start, { x: start.x, y: separatedLaneY }, { x: end.x, y: separatedLaneY }, end]);
    if (orthogonalRouteIsClear(separatedRoute, obstacles)) clearCandidates.push(separatedRoute);
  }
  clearCandidates.sort((left: dia.Point[], right: dia.Point[]) : number => routeLength(left) + routeConflictCost(left, previousRoutes) - routeLength(right) - routeConflictCost(right, previousRoutes) || left.length - right.length);
  const shortestClearRoute: dia.Point[] | undefined = clearCandidates.at(0);
  if (shortestClearRoute) return shortestClearRoute;
  const leftBoundary: number = Math.min(...Array.from(nodes.values()).map((node: dia.Element) : number => node.getBBox().x)) - 30;
  const rightBoundary: number = Math.max(...Array.from(nodes.values()).map((node: dia.Element) : number => node.getBBox().x + node.getBBox().width)) + 30;
  const topBoundary: number = Math.max(minimumY, Math.min(...Array.from(nodes.values()).map((node: dia.Element) : number => node.getBBox().y)) - 30);
  const bottomBoundary: number = Math.max(...Array.from(nodes.values()).map((node: dia.Element) : number => node.getBBox().y + node.getBBox().height)) + 30;
  const fallbackRoutes: dia.Point[][] = [
    [start, { x: leftBoundary, y: start.y }, { x: leftBoundary, y: end.y }, end],
    [start, { x: rightBoundary, y: start.y }, { x: rightBoundary, y: end.y }, end],
    [start, { x: start.x, y: topBoundary }, { x: end.x, y: topBoundary }, end],
    [start, { x: start.x, y: bottomBoundary }, { x: end.x, y: bottomBoundary }, end],
  ].map(simplifyOrthogonalRoute).filter((points: dia.Point[]) : boolean => orthogonalRouteIsClear(points, obstacles));
  fallbackRoutes.sort((left: dia.Point[], right: dia.Point[]) : number => routeLength(left) + routeConflictCost(left, previousRoutes) - routeLength(right) - routeConflictCost(right, previousRoutes));
  return fallbackRoutes.at(0) ?? [start, { x: start.x, y: end.y }, end];
}

function routeConflictCost(candidate: readonly dia.Point[], previousRoutes: readonly (readonly dia.Point[])[]): number {
  let cost: number = 0;
  for (const previousRoute of previousRoutes) {
    for (let candidateIndex: number = 1; candidateIndex < candidate.length; candidateIndex += 1) {
      const candidateStart: dia.Point = candidate[candidateIndex - 1]!;
      const candidateEnd: dia.Point = candidate[candidateIndex]!;
      for (let previousIndex: number = 1; previousIndex < previousRoute.length; previousIndex += 1) {
        const previousStart: dia.Point = previousRoute[previousIndex - 1]!;
        const previousEnd: dia.Point = previousRoute[previousIndex]!;
        const sameHorizontalLane: boolean = candidateStart.y === candidateEnd.y && previousStart.y === previousEnd.y && candidateStart.y === previousStart.y;
        const horizontalOverlap: number = sameHorizontalLane
          ? Math.max(0, Math.min(Math.max(candidateStart.x, candidateEnd.x), Math.max(previousStart.x, previousEnd.x)) - Math.max(Math.min(candidateStart.x, candidateEnd.x), Math.min(previousStart.x, previousEnd.x)))
          : 0;
        const sameVerticalLane: boolean = candidateStart.x === candidateEnd.x && previousStart.x === previousEnd.x && candidateStart.x === previousStart.x;
        const verticalOverlap: number = sameVerticalLane
          ? Math.max(0, Math.min(Math.max(candidateStart.y, candidateEnd.y), Math.max(previousStart.y, previousEnd.y)) - Math.max(Math.min(candidateStart.y, candidateEnd.y), Math.min(previousStart.y, previousEnd.y)))
          : 0;
        const perpendicularCrossing: boolean = candidateStart.x === candidateEnd.x && previousStart.y === previousEnd.y
          ? candidateStart.x > Math.min(previousStart.x, previousEnd.x) && candidateStart.x < Math.max(previousStart.x, previousEnd.x) && previousStart.y > Math.min(candidateStart.y, candidateEnd.y) && previousStart.y < Math.max(candidateStart.y, candidateEnd.y)
          : candidateStart.y === candidateEnd.y && previousStart.x === previousEnd.x
            && candidateStart.y > Math.min(previousStart.y, previousEnd.y) && candidateStart.y < Math.max(previousStart.y, previousEnd.y)
            && previousStart.x > Math.min(candidateStart.x, candidateEnd.x) && previousStart.x < Math.max(candidateStart.x, candidateEnd.x);
        cost += (horizontalOverlap + verticalOverlap) * 100 + (perpendicularCrossing ? 500 : 0);
      }
    }
  }
  return cost;
}

function simplifyOrthogonalRoute(points: readonly dia.Point[]): dia.Point[] {
  const simplified: dia.Point[] = [];
  for (const point of points) {
    const previous: dia.Point | undefined = simplified.at(-1);
    if (previous && previous.x === point.x && previous.y === point.y) continue;
    simplified.push(point);
    if (simplified.length < 3) continue;
    const first: dia.Point = simplified[simplified.length - 3]!;
    const middle: dia.Point = simplified[simplified.length - 2]!;
    if (first.x === middle.x && middle.x === point.x || first.y === middle.y && middle.y === point.y) simplified.splice(simplified.length - 2, 1);
  }
  return simplified;
}

function orthogonalRouteIsClear(points: readonly dia.Point[], obstacles: readonly RoutingObstacle[]): boolean {
  for (let index: number = 1; index < points.length; index += 1) {
    const start: dia.Point = points[index - 1]!;
    const end: dia.Point = points[index]!;
    for (const obstacle of obstacles) {
      const horizontalCrossing: boolean = start.y === end.y && start.y > obstacle.top && start.y < obstacle.bottom
        && Math.max(start.x, end.x) > obstacle.left && Math.min(start.x, end.x) < obstacle.right;
      const verticalCrossing: boolean = start.x === end.x && start.x > obstacle.left && start.x < obstacle.right
        && Math.max(start.y, end.y) > obstacle.top && Math.min(start.y, end.y) < obstacle.bottom;
      if (horizontalCrossing || verticalCrossing) return false;
    }
  }
  return true;
}

function routeLength(points: readonly dia.Point[]): number {
  let length: number = 0;
  for (let index: number = 1; index < points.length; index += 1) {
    const start: dia.Point = points[index - 1]!;
    const end: dia.Point = points[index]!;
    length += Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
  }
  return length;
}

// UNTRUST-ALLOW-NULLISH: This null sentinel marks unavailable or inapplicable metadata in the parsed model, preserving the distinction between absent data and a valid value that happens to be empty.
function pointerIsInsideElement(element: Element | null, clientX: number, clientY: number): boolean {
  if (!element) return false;
  const bounds: DOMRect = element.getBoundingClientRect();
  return clientX >= bounds.left && clientX <= bounds.right && clientY >= bounds.top && clientY <= bounds.bottom;
}

function addConnectorPort(portsByNodeSide: Map<string, ConnectorPort[]>, port: ConnectorPort): void {
  const key: string = `${port.nodeName}:${port.side}`;
  const existing: ConnectorPort[] = portsByNodeSide.get(key) ?? [];
  existing.push(port);
  portsByNodeSide.set(key, existing);
}

function compareConnectorPortOrder(left: ConnectorPort, right: ConnectorPort, nodes: ReadonlyMap<string, dia.Element>, side: ConnectorSideT): number {
  const leftNode: dia.Element | undefined = nodes.get(left.otherNodeName);
  const rightNode: dia.Element | undefined = nodes.get(right.otherNodeName);
  if (!leftNode || !rightNode) return 0;
  const leftPosition: dia.Point = leftNode.position();
  const rightPosition: dia.Point = rightNode.position();
  const leftCoordinate: number = side === 'left' || side === 'right' ? leftPosition.y + leftNode.size().height / 2 : leftPosition.x + leftNode.size().width / 2;
  const rightCoordinate: number = side === 'left' || side === 'right' ? rightPosition.y + rightNode.size().height / 2 : rightPosition.x + rightNode.size().width / 2;
  return leftCoordinate - rightCoordinate;
}

function sideToward(source: dia.Element, target: dia.Element): ConnectorSideT {
  const sourcePosition: dia.Point = source.position();
  const targetPosition: dia.Point = target.position();
  const horizontalDistance: number = targetPosition.x + target.size().width / 2 - sourcePosition.x - source.size().width / 2;
  const verticalDistance: number = targetPosition.y + target.size().height / 2 - sourcePosition.y - source.size().height / 2;
  if (Math.abs(horizontalDistance) >= Math.abs(verticalDistance)) return horizontalDistance >= 0 ? 'right' : 'left';
  return verticalDistance >= 0 ? 'bottom' : 'top';
}

function verticalSideToward(source: dia.Element, target: dia.Element): ConnectorSideT {
  const sourceBox: dia.BBox = source.getBBox();
  const targetBox: dia.BBox = target.getBBox();
  return targetBox.y + targetBox.height / 2 >= sourceBox.y + sourceBox.height / 2 ? 'bottom' : 'top';
}

function oppositeSide(side: ConnectorSideT): ConnectorSideT {
  if (side === 'left') return 'right';
  if (side === 'right') return 'left';
  if (side === 'top') return 'bottom';
  return 'top';
}

function setConnectorHoverState(connectors: readonly SVGElement[], className: string, isHovered: boolean): void {
  for (const connector of connectors) {
    const belongsToClass: boolean = connector.getAttribute('data-source-class') === className || connector.getAttribute('data-target-class') === className;
    if (!belongsToClass) continue;
    // UNTRUST-ALLOW-NULLISH: A connector SVG group can be rebuilt during paper updates, so its line selector may be absent and must be ignored for this update.
    const line: Element | null = connector.querySelector('[joint-selector="line"]');
    if (!(line instanceof SVGElement)) continue;
    line.classList.toggle('connector-flowing', isHovered);
    line.setAttribute('stroke-width', isHovered ? '4' : '2');
    line.setAttribute('stroke', isHovered ? '#233f73' : '#7488a5');
  }
}
