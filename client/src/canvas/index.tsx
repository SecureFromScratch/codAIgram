import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { dia, shapes } from '@joint/core';
import type { CompositeTypeT, ClassDetails } from '@codaigram/shared/class-types';
import type { Result } from 'neverthrow';
import type { ArchitecturalModule } from '../architecture/index';
import type { ClassContextMenuT, EffectCleanupT, BridgeConnectionStatusT } from '../ui-state/index';
import { Model } from '../model-current/index';
import type { Diagram, Relation } from '../model/index';
import { formatMember, type MemberDisplay, type Parameter } from '../signatures/index';
import { scheduleClick } from '../click-timer/index';

export declare abstract class CanvasModule extends ArchitecturalModule {}

type SourceCodeStateT = 'not-requested' | 'loading' | 'loaded' | 'unavailable';

interface ActualCodeScrollbarDrag {
  element: HTMLElement;
  startY: number;
  startScrollTop: number;
  scrollRange: number;
  thumbRange: number;
}

type ActualCodeScrollbarDragT = ActualCodeScrollbarDrag;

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
  left: number;
  top: number;
};

type VisibleClassTooltipT = Extract<ClassTooltipStateT, { visible: true }>;

interface ClassTooltipViewProps {
  tooltip: VisibleClassTooltipT;
  onActualCodeMouseDown: (event: React.MouseEvent<HTMLElement>) => void;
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
  attrs: ClassBoxAnnotationAttributes;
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

function ClassTooltipView({ tooltip, onActualCodeMouseDown }: ClassTooltipViewProps): ReactElement {
  return <div role="tooltip" className="method-tooltip" style={{ left: tooltip.left, top: tooltip.top }}>
    <strong>{tooltip.name}</strong>
    {tooltip.sourceFile && <div>File: {tooltip.sourceFile}</div>}
    {tooltip.modifiedAt && <div>Modified: <time dateTime={tooltip.modifiedAt}>{tooltip.modifiedAt}</time></div>}
    {tooltip.sourceCodeState !== 'not-requested' && <>
      <hr />
      {tooltip.sourceCodeState === 'loaded' && <pre className="actual-code-snippet" onMouseDown={onActualCodeMouseDown}>{actualCodeMarkup(tooltip.sourceCode)}</pre>}
      {tooltip.sourceCodeState === 'unavailable' && <div>Code unavailable</div>}
      {tooltip.sourceCodeState === 'loading' && <div>Loading code…</div>}
    </>}
  </div>;
}

function argumentColor(index: number): string { return `hsl(${(index * 137.508) % 360} 85% 78%)`; }

function compositeTypeText(type: CompositeTypeT): string {
  if (typeof type === 'string') return type;
  if (Array.isArray(type)) return type.map((value: string) : string => `'${value}'`).join(' | ');
  return `{ ${Array.from(type.entries(), ([name, value]: [string, CompositeTypeT]) : string => `${name}: ${compositeTypeText(value)}`).join(', ')} }`;
}

const GRAPH_TYPE_EXCLUSIONS: ReadonlySet<string> = new Set<string>([
  'string', 'number', 'boolean', 'bigint', 'symbol', 'undefined', 'null', 'void', 'never', 'unknown', 'any', 'object',
  'integer', 'positive', 'datetime', 'Array', 'ReadonlyArray', 'Promise', 'Map', 'ReadonlyMap', 'Set', 'ReadonlySet',
  'WeakMap', 'WeakSet', 'Record', 'Partial', 'Required', 'Readonly', 'Pick', 'Omit', 'Exclude', 'Extract',
  'NonNullable', 'ReturnType', 'Parameters', 'ConstructorParameters', 'InstanceType', 'ThisType', 'Awaited',
  'Date', 'RegExp', 'Error', 'Function', 'Object', 'String', 'Number', 'Boolean', 'keyof', 'typeof', 'infer',
  'extends', 'readonly', 'new', 'this', 'true', 'false',
]);

function graphTypeIdentifiers(type: CompositeTypeT): string[] {
  if (typeof type === 'string') return Array.from(type.matchAll(/[A-Za-z_$][A-Za-z0-9_$]*/gu), (match: RegExpMatchArray) : string => match[0]).filter((name: string) : unknown => !GRAPH_TYPE_EXCLUSIONS.has(name));
  if (Array.isArray(type)) return [];
  return Array.from(type.values()).flatMap(graphTypeIdentifiers);
}

function typeCanHoldMethods(type: CompositeTypeT, visited: ReadonlySet<string> = new Set<string>()): boolean {
  if (typeof type !== 'string') return Array.isArray(type) ? false : Array.from(type.values()).some((value: CompositeTypeT) : boolean => typeCanHoldMethods(value, visited));
  if (type.includes('=>') || /\bFunction\b/u.test(type)) return true;
  return graphTypeIdentifiers(type).some((name: string) : boolean => {
    if (visited.has(name)) return false;
    const candidate: Result<ClassDetails, Error> = Model.current.tryGetModel(name);
    if (!candidate.isOk()) return false;
    if (candidate.value.state === 'delegate') return true;
    if (candidate.value.state !== 'alias' || candidate.value.aliasType === undefined) return false;
    return typeCanHoldMethods(candidate.value.aliasType, new Set<string>([...visited, name]));
  });
}

function classCanHoldMethods(details: ClassDetails): boolean {
  if (details.state === 'union' && details.aliasType !== undefined && typeCanHoldMethods(details.aliasType)) return true;
  return details.methods.some((member: ClassDetails['methods'][number]) : boolean => member.overloads.some((overload: ClassDetails['methods'][number]['overloads'][number]) : boolean => {
    if (overload.length === 0 || overload.some((field) : boolean => field.arg === '+RET' || !field.arg.startsWith('+'))) return true;
    return overload.some((field) : boolean => typeCanHoldMethods(field.t));
  }));
}

function classIsPlainData(details: ClassDetails): boolean {
  if (details.state === 'union') return !classCanHoldMethods(details);
  const hasDataFields: boolean = details.methods.some((member: ClassDetails['methods'][number]) : boolean => member.overloads.some((overload: ClassDetails['methods'][number]['overloads'][number]) : boolean =>
    overload.some((field) : boolean => field.arg.startsWith('+') && field.arg !== '+RET')));
  return hasDataFields && !classCanHoldMethods(details);
}

function packGraphBoxes(nodes: readonly dia.Element[], firstY: number, horizontalGap: number, verticalGap: number): number {
  let x: number = 20;
  let y: number = firstY;
  let rowHeight: number = 0;
  let bottom: number = firstY;
  nodes.forEach((node: dia.Element) => {
    const size: { width: number; height: number } = node.size();
    if (x + size.width > 1080 && x > 20) {
      x = 20;
      y += rowHeight + verticalGap;
      rowHeight = 0;
    }
    node.position(x, y);
    x += size.width + horizontalGap;
    rowHeight = Math.max(rowHeight, size.height);
    bottom = Math.max(bottom, y + size.height);
  });
  return bottom;
}

// TEMPORARY COMPONENT FILTER FEATURE: Do not create placeholder nodes for classes absent from a component-scoped model.
function graphClassTargets(name: string, visited: ReadonlySet<string> = new Set<string>(), showUnmodeledTargets: boolean = true): string[] {
  if (visited.has(name)) return [];
  const model: Result<ClassDetails, Error> = Model.current.tryGetModel(name);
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
  const [contextMenu, setContextMenu]: [ClassContextMenuT, React.Dispatch<React.SetStateAction<ClassContextMenuT>>] = useState<ClassContextMenuT>({ status: 'closed' });
  const [showActualCode, setShowActualCode]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = useState<boolean>(false);
  const [actualCodeCache, setActualCodeCache]: [ReadonlyMap<string, string>, React.Dispatch<React.SetStateAction<ReadonlyMap<string, string>>>] = useState<ReadonlyMap<string, string>>(new Map<string, string>());
  const actualCodeRequests: React.RefObject<Set<string>> = useRef<Set<string>>(new Set<string>());
  // UNTRUST-ALLOW-NULLISH: The drag ref starts empty and is populated only during an active scrollbar gesture; DOM movement handlers must ignore that idle state.
  const actualCodeScrollbarDrag: React.RefObject<ActualCodeScrollbarDragT | null> = useRef<ActualCodeScrollbarDragT | null>(null);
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
    const graph: dia.Graph = new dia.Graph({}, { cellNamespace: shapes });
    const surface: HTMLDivElement = document.createElement('div');
    canvasHost.appendChild(surface);
    const paper: dia.Paper = new dia.Paper({
      el: surface,
      model: graph,
      width: 1100,
      height: Math.max(canvasHost.clientHeight, 700),
      gridSize: 20,
      drawGrid: true,
      interactive: false,
      cellViewNamespace: shapes,
      background: { color: '#f8fafc' } });
    const graphTopPadding: number = window.innerHeight * 0.01;
    function formatClassMember(member: string, name: string): MemberDisplay {
      const details: Result<ClassDetails, Error> = Model.current.tryGetModel(name);
      const writable: string[] = details.isOk() ? details.value.methods.filter((item) : unknown => item.overloads.some((overload) : unknown => overload.some((field) : unknown => field.arg === '+RW' || field.arg === '+SET'))).map((item) : string => item.name) : [];
      const delegateTypes: string[] = Model.current.getClassNames().filter((className: string) : unknown => {
        const classDetails: Result<ClassDetails, Error> = Model.current.tryGetModel(className);
        return classDetails.isOk() && classDetails.value.state === 'delegate';
      });
      const aliasTypes: Map<string, string> = new Map<string, string>();
      for (const className of Model.current.getClassNames()) {
        const classDetails: Result<ClassDetails, Error> = Model.current.tryGetModel(className);
        if (classDetails.isOk() && classDetails.value.state === 'alias' && classDetails.value.aliasType !== undefined) {
          aliasTypes.set(className, compositeTypeText(classDetails.value.aliasType));
        }
      }
      const display: MemberDisplay = formatMember(member, writable, delegateTypes, aliasTypes);
      // UNTRUST-ALLOW-NULLISH: Non-property member signatures do not match this alias-expansion probe and should simply skip property alias formatting.
      const property: RegExpMatchArray | null = member.match(/^\s*[A-Za-z_][A-Za-z0-9_]*\s*:\s*([A-Za-z_][A-Za-z0-9_]*)\s*$/u);
      const aliasName: string | undefined = property?.[1];
      if (aliasName) {
        const alias: Result<ClassDetails, Error> = Model.current.tryGetModel(aliasName);
        if (alias.isOk() && alias.value.state === 'alias' && alias.value.aliasType !== undefined) {
          display.aliasExpansion = `         (\u{1F3AD}${compositeTypeText(alias.value.aliasType)})`;
        }
      }
      return display;
    }
    function classHeaderText(name: string, width: number, state?: string): string {
      const details: Result<ClassDetails, Error> = Model.current.tryGetModel(name);
      const delegate: boolean = state === 'delegate' || details.isOk() && details.value.state === 'delegate';
      const union: boolean = state === 'union' || details.isOk() && details.value.state === 'union';
      if (union) return `\u{1F500}${fitText(name, width - 22, 'bold 17px Arial')}`;
      return delegate ? `${fitText(name, width - 22, 'bold 17px Arial')}⚡` : fitText(name, width, 'bold 17px Arial');
    }
    const members: MemberDisplay[] = diagram.members.map((member: string) : MemberDisplay => formatClassMember(member, diagram.title));
    function unionPanelRows(panels: readonly { type: string; aliasExpansion?: string }[]): string[] {
      const rows: string[] = [];
      for (const [index, panel] of panels.entries()) {
        rows.push(fitText(panel.type, 176, '13px monospace'));
        if (panel.aliasExpansion) rows.push(fitText(panel.aliasExpansion, 176, '13px monospace'));
        if (index + 1 < panels.length) rows.push('\u2500'.repeat(22));
      }
      return rows;
    }
    const rows: string[] = diagram.state === 'union' && diagram.unionPanels ? unionPanelRows(diagram.unionPanels) : members.flatMap((member: MemberDisplay) : string | readonly string[] => [
      fitText(member.text, 176, '13px monospace'),
      ...(member.aliasExpansion ? [fitText(member.aliasExpansion, 176, '13px monospace')] : []),
    ]);
    const annotations: ClassBoxAnnotation[] = [];
    let offset: number = 0;
    for (const [index, member] of members.entries()) {
      const row: string = fitText(member.text, 176, '13px monospace');
      annotations.push({
        start: offset,
        end: offset + row.length,
        attrs: {
          'data-method-tooltip': member.tooltip,
          'data-method-index': String(index),
          'data-member-change': diagram.memberStatuses?.at(index) ?? 'normal',
          fill: diagram.memberStatuses?.at(index) === 'changed' ? '#2563eb' : '#24324b',
          'text-decoration': diagram.memberStatuses?.at(index) === 'deleted' ? 'line-through' : 'none',
          'aria-describedby': 'method-tooltip',
          tabindex: 0 } });
      offset += row.length + 1;
      if (member.aliasExpansion) offset += fitText(member.aliasExpansion, 176, '13px monospace').length + 1;
    }
    const height: number = Math.max(70, 54 + rows.length * 18);
    const source: dia.Element = rows.length === 0 ? new shapes.standard.Rectangle() : new shapes.standard.HeaderedRectangle();
    source.position(50, graphTopPadding); source.resize(rows.length === 0 ? 150 : 200, rows.length === 0 ? 30 : height);
    if (rows.length === 0) source.attr({
      body: { fill: '#e8efff', stroke: '#b5c2d3', strokeWidth: 1.5 },
      label: {
        text: classHeaderText(diagram.title, 130, diagram.state),
        fill: '#233f73',
        fontFamily: 'Arial',
        fontSize: 17,
        fontWeight: 'bold' },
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
        y: 15 },
      bodyText: {
        text: rows.join('\n'),
        annotations,
        fill: '#24324b',
        fontFamily: 'monospace',
        fontSize: 13,
        textAnchor: 'start',
        x: 12,
        y: 42,
        textVerticalAnchor: 'top' } });
    source.addTo(graph);
    const nodeNames: Set<string> = new Set<string>();
    const addRelationTarget = (relation: Relation): void => {
      graphClassTargets(relation.target, new Set<string>(), !componentFilterActive).forEach((target: string) => nodeNames.add(target));
    };
    diagram.targets.forEach(addRelationTarget);
    (diagram.classes ?? []).forEach((item: Diagram) => { item.targets.forEach(addRelationTarget); });
    nodeNames.delete(diagram.title);
    for (const className of Model.current.getClassNames()) {
      const classModel: Result<ClassDetails, Error> = Model.current.tryGetModel(className);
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
        const alias: Result<ClassDetails, Error> = Model.current.tryGetModel(item.title);
        if (alias.isOk() && alias.value.aliasType !== undefined) graphTypeIdentifiers(alias.value.aliasType).forEach((target: string) => graphClassTargets(target, new Set<string>(), !componentFilterActive).forEach((resolved: string) => nodeNames.add(resolved)));
        continue;
      }
      if (item.members.length === 0 && item.state !== 'union') { nodeNames.add(item.title); continue; }
      nodeNames.delete(item.title);
      const full: shapes.standard.HeaderedRectangle = new shapes.standard.HeaderedRectangle();
      const entries: MemberDisplay[] = item.members.map((member: string) : MemberDisplay => formatClassMember(member, item.title));
      const rows: string[] = item.state === 'union' && item.unionPanels ? unionPanelRows(item.unionPanels) : entries.flatMap((entry: MemberDisplay) : string | readonly string[] => [
        fitText(entry.text, 176, '13px monospace'),
        ...(entry.aliasExpansion ? [fitText(entry.aliasExpansion, 176, '13px monospace')] : []),
      ]);
      const annotations: ClassBoxAnnotation[] = [];
      let offset: number = 0;
      for (const [entryIndex, entry] of entries.entries()) {
        const row: string = fitText(entry.text, 176, '13px monospace');
        annotations.push({
          start: offset,
          end: offset + row.length,
          attrs: {
            'data-method-tooltip': entry.tooltip,
            'data-method-index': String(memberOffset + entryIndex),
            'data-member-change': item.memberStatuses?.at(entryIndex) ?? 'normal',
            fill: item.memberStatuses?.at(entryIndex) === 'changed' ? '#2563eb' : '#24324b',
            'text-decoration': item.memberStatuses?.at(entryIndex) === 'deleted' ? 'line-through' : 'none',
            'aria-describedby': 'method-tooltip',
            tabindex: 0 } });
        offset += row.length + 1;
        if (entry.aliasExpansion) offset += fitText(entry.aliasExpansion, 176, '13px monospace').length + 1;
      }
      memberOffset += entries.length;
      full.position(400 + (index % 2) * 250, graphTopPadding + Math.floor(index / 2) * 200); full.resize(200, Math.max(70, 54 + rows.length * 18));
      full.attr({
        body: { fill: '#fff', stroke: '#b5c2d3', strokeWidth: 1.5 },
        header: { fill: '#e8efff', stroke: '#b5c2d3', height: 30 },
        headerText: {
          text: classHeaderText(item.title, 180, item.state),
          fill: '#233f73',
          fontFamily: 'Arial',
          fontSize: 17,
          fontWeight: 'bold',
          y: 15 },
        bodyText: {
          text: rows.join('\n'),
          annotations,
          fill: '#24324b',
          fontFamily: 'monospace',
          fontSize: 13,
          textAnchor: 'start',
          x: 12,
          y: 42,
          textVerticalAnchor: 'top' } });
      full.addTo(graph); nodes.set(item.title, full);
    }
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
    const classes: Diagram[] = [diagram, ...(diagram.classes ?? [])];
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
      for (const target of targets) {
      const link: shapes.standard.Link = new shapes.standard.Link();
      link.router('rightAngle');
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
        position: { distance: 0.5, offset: -14 },
        attrs: {
          text: { text: relation.name, fontSize: 13, fill: '#233f73' } } });
      if (relation.multiplicity === 'many') labels.push({
        position: { distance: 0.88, offset: -12 },
        attrs: { text: { text: '*', fontSize: 20, fill: '#233f73' } } });
      link.labels(labels); link.addTo(graph); link.toBack();
      }
      }
    }
    // Put connected behavior boxes at the graph top, standalone behavior boxes next, and plain data at the bottom.
    const bottomNames: Set<string> = new Set<string>();
    for (const [name] of nodes) {
      const details: Result<ClassDetails, Error> = Model.current.tryGetModel(name);
      if (!details.isOk()) continue;
      const isUnconnectedPartial: boolean = details.value.state === 'partial' && !connectedNames.has(name);
      if (classIsPlainData(details.value) || isUnconnectedPartial) bottomNames.add(name);
    }
    const connectedBehaviorEntries: [string, dia.Element][] = Array.from(nodes.entries())
      .filter(([name]: [string, dia.Element]) : unknown => connectedNames.has(name) && !bottomNames.has(name));
    const rootConnectedEntry: [string, dia.Element] | undefined = connectedBehaviorEntries.find(([name]: [string, dia.Element]) : unknown => name === diagram.title);
    const connectedBehaviorNodes: dia.Element[] = [
      ...(rootConnectedEntry ? [rootConnectedEntry[1]] : []),
      ...connectedBehaviorEntries.filter(([name]: [string, dia.Element]) : unknown => name !== diagram.title).map(([, node]: [string, dia.Element]) : dia.Element => node),
    ];
    const connectedBehaviorBottom: number = packGraphBoxes(connectedBehaviorNodes, graphTopPadding, 50, 80);
    const regularStandaloneNodes: dia.Element[] = Array.from(nodes.entries())
      .filter(([name]: [string, dia.Element]) : unknown => !connectedNames.has(name) && !bottomNames.has(name))
      .map(([, node]: [string, dia.Element]) : dia.Element => node);
    const regularStandaloneBottom: number = packGraphBoxes(regularStandaloneNodes, connectedBehaviorNodes.length > 0 ? connectedBehaviorBottom + 24 : graphTopPadding, 16, 16);
    const regularGraphBottom: number = Math.max(graphTopPadding, connectedBehaviorBottom, regularStandaloneBottom);
    const bottomConnectedNodes: dia.Element[] = Array.from(nodes.entries())
      .filter(([name]: [string, dia.Element]) : unknown => bottomNames.has(name) && connectedNames.has(name))
      .map(([, node]: [string, dia.Element]) : dia.Element => node);
    const bottomConnectedBottom: number = packGraphBoxes(bottomConnectedNodes, regularGraphBottom > graphTopPadding ? regularGraphBottom + 24 : graphTopPadding, 50, 80);
    const bottomStandaloneNodes: dia.Element[] = Array.from(nodes.entries())
      .filter(([name]: [string, dia.Element]) : unknown => bottomNames.has(name) && !connectedNames.has(name))
      .map(([, node]: [string, dia.Element]) : dia.Element => node);
    const bottomStandaloneTop: number = bottomConnectedNodes.length > 0 ? bottomConnectedBottom + 24 : regularGraphBottom > graphTopPadding ? regularGraphBottom + 24 : graphTopPadding;
    packGraphBoxes(bottomStandaloneNodes, bottomStandaloneTop, 16, 16);
    const classContentBottom: number = Math.max(graphTopPadding, ...Array.from(nodes.values())
      .map((node: dia.Element) : number => node.position().y + node.size().height));
    paper.setDimensions(1100, Math.max(canvasHost.clientHeight, classContentBottom + window.innerHeight * 0.01));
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
      paper.remove();
      surface.remove();
    };
  }, [diagram, componentFilterActive, partialRetention, visible, focusRequest]);
  function showTooltip(target: EventTarget, container: HTMLElement): void {
    if (!(target instanceof Element)) return;
    // UNTRUST-ALLOW-NULLISH: Element.closest returns null for pointer events outside a class heading; only an existing heading can show class source information.
    const classNameElement: Element | null = target.closest('text[joint-selector="headerText"], text[joint-selector="label"]');
    if (classNameElement) {
      const name: string = classNameElement.closest('[data-class-name]')?.getAttribute('data-class-name') ?? '';
      const details: Result<ClassDetails, Error> = Model.current.tryGetModel(name);
      const sourceFile: string = details.isOk() ? details.value.sourceFile ?? '' : '';
      const modifiedAt: string = details.isOk() ? details.value.modifiedAt ?? '' : '';
      const bounds: DOMRect = classNameElement.getBoundingClientRect();
      const parent: DOMRect = container.getBoundingClientRect();
      const showCode: boolean = showActualCode;
      const cachedCode: string | undefined = actualCodeCache.get(name);
      const maxTooltipHeight: number = Math.min(Math.max(0, container.clientHeight - 16), window.innerHeight * 0.6);
      const maxTooltipTop: number = Math.max(8, container.clientHeight - maxTooltipHeight - 8);
      setClassTooltip({
        visible: true,
        name,
        sourceFile,
        modifiedAt,
        sourceCodeState: sourceCodeState(showCode, cachedCode, sourceFile),
        sourceCode: cachedCode ?? '',
        left: Math.max(8, Math.min(bounds.left - parent.left, parent.width - 288)),
        top: Math.min(maxTooltipTop, Math.max(8, bounds.bottom - parent.top + 6)),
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
            left: current.left,
            top: current.top,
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
            left: current.left,
            top: current.top,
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
    setTooltip({
      visible: true,
      index,
      left: Math.max(8, Math.min(bounds.right - parent.left + 14, parent.width - 288)),
      top: Math.max(8, bounds.bottom - parent.top + 6),
      anchorTop: bounds.top - parent.top });
  }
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
    showTooltip(event.target, event.currentTarget);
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
    const details: Result<ClassDetails, Error> = Model.current.tryGetModel(className);
    return details.isOk() && details.value.state === 'delegate';
  });
  const aliasTypes: Map<string, string> = new Map<string, string>();
  Model.current.getClassNames().forEach((className: string) => {
    const details: Result<ClassDetails, Error> = Model.current.tryGetModel(className);
    if (details.isOk() && details.value.state === 'alias' && details.value.aliasType !== undefined) aliasTypes.set(className, compositeTypeText(details.value.aliasType));
  });
  const member: MemberDisplay = tooltip.visible ? (allMembers.map((item: string) : MemberDisplay => formatMember(item, [], delegateTypes, aliasTypes)).at(tooltip.index) ?? { text: '', tooltip: '' }) : { text: '', tooltip: '' };
  const clickTimer: React.RefObject<number> = useRef<number>(0);
  // UNTRUST-ALLOW-NULLISH: The context menu element does not exist while the menu is closed or before mount; outside-click handling checks this ref before inspecting containment.
  const contextMenuElement: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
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
    {classTooltip.visible && <ClassTooltipView tooltip={classTooltip} onActualCodeMouseDown={startActualCodeScrollbarDrag} />}
    {contextMenu.status === 'open' && <div ref={contextMenuElement} className="class-context-menu" role="menu" aria-label="Class actions" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={(event: React.MouseEvent<HTMLDivElement>) => event.stopPropagation()}>
      {bridgeConnectionStatus === 'connected' && contextMenu.showActualCode && <button type="button" role="menuitemcheckbox" aria-checked={showActualCode} onClick={() => setShowActualCode((current: boolean) => !current)}><span aria-hidden="true">{showActualCode ? '☑' : '☐'}</span> Show actual code</button>}
      {bridgeConnectionStatus === 'connected' && contextMenu.memberTooltip && <button type="button" role="menuitem" onClick={() => { contextMenuIsOpen.current = false; onAskAbout(contextMenu.className, contextMenu.memberTooltip?.split(/[(:]/)[0]?.trim() ?? ''); setContextMenu({ status: 'closed' }); }}>Ask about...</button>}
      {bridgeConnectionStatus === 'connected' && contextMenu.showActualCode && <button type="button" role="menuitem" onClick={() => { contextMenuIsOpen.current = false; onAskAbout(contextMenu.className, ''); setContextMenu({ status: 'closed' }); }}>Ask about...</button>}
      {bridgeConnectionStatus !== 'connected' && <button type="button" role="menuitem" onClick={() => { contextMenuIsOpen.current = false; onConnect(); setContextMenu({ status: 'closed' }); }}>Connect to VSCode</button>}
      <button type="button" role="menuitem" onClick={() => { contextMenuIsOpen.current = false; onSelect(contextMenu.className, false); setContextMenu({ status: 'closed' }); }}>Show class</button>
      <button type="button" role="menuitem" onClick={() => { contextMenuIsOpen.current = false; onEditChain(contextMenu.className); setContextMenu({ status: 'closed' }); }}>Edit chain</button>
    </div>}
  </div>;
}
