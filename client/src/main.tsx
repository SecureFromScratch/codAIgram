/// <reference types="vite/client" />
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { EditorState, Transaction } from '@codemirror/state';
import { history, historyKeymap } from '@codemirror/commands';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import { dia, shapes } from '@joint/core';
import type { Result } from 'neverthrow';
import type { CompositeTypeT } from '@codaigram/shared/class-types';
import { parseDiagram, type Diagram, type ParseResultT, type Relation } from './model';
import { classDetailsToDiagram, classDetailsToDiagramSet, loadClassDetails, type ClassDetails, type ClassInventoryT } from './class-details';
import { formatMember, type MemberDisplay, type Parameter } from './signatures';
import { dslErrorsFor, dslErrorTooltip, dslHighlighting } from './dsl-highlighting';
import { scheduleClick } from './click-timer';
import { logAndThrow } from './client_utils';
import { readAppStorageValue, writeAppStorageValue } from './app-storage';
import type { AppStorageKeyT, AppStorageReadT } from './app-storage';
import { loadTestsInventory, type TestCaseDetails } from './tests-inventory';
import { createProject as createProjectRequest, DEFAULT_PROJECT_NAME, loadProjectNames, NEW_PROJECT_OPTION } from './projects';
import { ClassWorkspaceModel, Model } from './workspace-model';
import { bridgeConnectionFailureMessage, clearPersistedVscodeBridgeSession, connectToVscodeBridge, loadPersistedVscodeBridgeSession, savePersistedVscodeBridgeSession, workspaceFolderDisplayName, workspaceFolderDisplayPath, type PersistedVscodeBridgeSessionT, type VscodeBridgeConnectionT, type VscodeWorkspaceFolderT } from './vscode-bridge';
import { buildChatPromptOptions } from './chat-workspace';
import type { GetCodeResultT } from '@codaigram/bridge-protocol/client';
import type { TestFlow } from '@codaigram/bridge-protocol/test-flow';
import { buildSequenceDiagram, type TestSequenceDiagramT } from './test-sequence';
import './style.css';

window.logAndThrow = logAndThrow;

type ClassContextMenuT = { status: 'closed' } | {
  status: 'open';
  className: string;
  x: number;
  y: number;
  memberTooltip?: string;
  showActualCode?: 'shown' };
type ChatPanelStateT = 'open' | 'closed';
interface RelatedPromptContext {
  readonly relatedFile: string;
  readonly relatedClass: string;
  readonly relatedMember: string }
type RelatedPromptContextT = RelatedPromptContext;
const EMPTY_RELATED_PROMPT_CONTEXT: RelatedPromptContextT = { relatedFile: '', relatedClass: '', relatedMember: '' };
type NewProjectDialogStatusT = 'open' | 'closed';
type ProjectSettingsDialogStatusT = 'open' | 'closed';
type BridgeConnectionStatusT = 'connected' | 'disconnected';
type BridgeRequestStatusT = 'idle' | 'connecting';
type EffectCleanupT = () => void;
type SourceCodeStateT = 'not-requested' | 'loading' | 'loaded' | 'unavailable';
interface ChatMessage {
  readonly role: 'user' | 'assistant';
  readonly text: string;
}
type ChatMessageT = ChatMessage;
interface ChatPanelProps {
  readonly onClose: () => void;
  readonly bridgeConnectionStatus: BridgeConnectionStatusT;
  readonly onConnect: () => void;
  readonly onSend: (prompt: string) => Promise<string>;
  readonly askAboutHeader: React.ReactNode | undefined;
}
interface NewProjectDialogProps {
  readonly onCancel: () => void;
  readonly onCreate: (projectName: string) => Promise<void>;
}
interface VscodeBridgeSettingsDialogProps {
  readonly connectionStatus: BridgeConnectionStatusT;
  readonly requestStatus: BridgeRequestStatusT;
  readonly connectionUrl: string;
  readonly workspaces: readonly VscodeWorkspaceFolderT[];
  readonly selectedWorkspaceUris: readonly string[];
  readonly selectedAgentUris: readonly string[];
  readonly errorMessage: string;
  readonly onCancel: () => void;
  readonly onConnectionUrlChange: (value: string) => void;
  readonly onWorkspaceToggle: (uri: string) => void;
  readonly onWorkspaceCycle: (uri: string) => void;
  readonly onConnect: () => void;
}
interface VscodeWorkspaceListProps {
  readonly folders: readonly VscodeWorkspaceFolderT[];
  readonly depth: number;
  readonly selectedWorkspaceUris: readonly string[];
  readonly selectedAgentUris: readonly string[];
  readonly expandedUris: ReadonlySet<string>;
  readonly onExpandedToggle: (uri: string) => void;
  readonly onSelectionErrorClear: () => void;
  readonly onWorkspaceToggle: (uri: string) => void;
  readonly onWorkspaceCycle: (uri: string) => void;
}
interface VscodeWorkspaceRowProps extends Omit<VscodeWorkspaceListProps, 'folders' | 'depth'> {
  readonly workspace: VscodeWorkspaceFolderT;
  readonly depth: number;
}
interface TestsWorkspaceProps {
  readonly tests: readonly TestCaseDetails[];
  readonly flowState: TestFlowLoadStateT;
  readonly onSelectTest: (test: TestCaseDetails) => void;
  readonly onConnect: () => void;
}
interface TestGroupViewProps {
  readonly groupName: string;
  readonly tests: readonly TestCaseDetails[];
  readonly selectedIdentity: string;
  readonly onSelectTest: (test: TestCaseDetails) => void;
}
interface TestCaseViewProps {
  readonly test: TestCaseDetails;
  readonly selectionState: 'selected' | 'not-selected';
  readonly onSelectTest: (test: TestCaseDetails) => void;
}
interface ActualCodeScrollbarDrag {
  element: HTMLElement;
  startY: number;
  startScrollTop: number;
  scrollRange: number;
  thumbRange: number;
}
type ActualCodeScrollbarDragT = ActualCodeScrollbarDrag;

function sourceCodeState(showCode: boolean, cachedCode: string | undefined, sourceFile: string | undefined): SourceCodeStateT {
  if (!showCode) return 'not-requested';
  if (cachedCode) return 'loaded';
  if (sourceFile) return 'loading';
  return 'unavailable';
}

function chooseInitialProjectName(savedProjectName: string | undefined, sortedNames: readonly string[]): string {
  if (savedProjectName && sortedNames.includes(savedProjectName)) return savedProjectName;
  if (sortedNames.includes(DEFAULT_PROJECT_NAME)) return DEFAULT_PROJECT_NAME;
  return sortedNames.at(0) ?? '';
}

function sequenceMessageText(message: TestSequenceDiagramT['messages'][number]): string {
  if (message.kind === 'assertion') return `Assertion: ${message.label}`;
  if (message.kind === 'resume') return `Flow resumes with participants: ${(message.participants ?? []).join(', ')}`;
  if (message.kind === 'return') return `${message.from} returns to ${message.to}: ${message.label}`;
  let recursiveSuffix: string = '';
  if (message.kind === 'recursive') recursiveSuffix = ' (recursive call)';
  return `${message.from} calls ${message.to}: ${message.label}${recursiveSuffix}`;
}
type TestFlowLoadStateT =
  | { readonly status: 'idle' }
  | { readonly status: 'loading'; readonly identity: string; }
  | {
      readonly status: 'ready';
      readonly identity: string;
      readonly flow: TestFlow;
    }
  | {
      readonly status: 'unavailable';
      readonly identity: string;
      readonly reason: string;
    }
  | {
      readonly status: 'error';
      readonly identity: string;
      readonly reason: string;
    };

function loadEditorPercent(): number {
  try {
    const key: AppStorageKeyT = 'editorPercent';
    const stored: AppStorageReadT = readAppStorageValue(key);
    if (stored.state === 'missing') return 42;
    const parsed: number = Number(stored.value);
    return Number.isFinite(parsed) && parsed >= 20 && parsed <= 80 ? parsed : 42;
  } catch (error: unknown) {
    console.warn('Could not read the saved workspace split.', error);
    return 42;
  }
}

function saveEditorPercent(value: number): void {
  try {
    const key: AppStorageKeyT = 'editorPercent';
    writeAppStorageValue(key, String(value));
  } catch (error: unknown) {
    console.warn('Could not save the workspace split.', error);
  }
}

function loadVscodeWorkspaceSelection(): readonly string[] {
  try {
    const key: AppStorageKeyT = 'vscodeBridgeWorkspaceUris';
    const stored: AppStorageReadT = readAppStorageValue(key);
    if (stored.state === 'missing') return [];
    const parsed: unknown = JSON.parse(stored.value) as unknown;
    return Array.isArray(parsed) && parsed.every((uri: unknown) : boolean => typeof uri === 'string') ? parsed : [];
  } catch (error: unknown) {
    console.warn('Could not read saved VS Code workspace selections.', error);
    return [];
  }
}

function saveVscodeWorkspaceSelection(uris: readonly string[]): void {
  try {
    const key: AppStorageKeyT = 'vscodeBridgeWorkspaceUris';
    writeAppStorageValue(key, JSON.stringify(uris));
  } catch (error: unknown) {
    console.warn('Could not save VS Code workspace selections.', error);
  }
}

function loadSavedProjectName(): string | undefined {
  const storedProject: AppStorageReadT = readAppStorageValue('selectedProject');
  // UNTRUST-ALLOW-NULLISH: A missing or invalid persisted selection is intentionally represented as undefined so startup can choose the configured default project.
  if (storedProject.state !== 'present' || !/^[A-Za-z0-9_-]{1,100}$/u.test(storedProject.value)) return undefined;
  return storedProject.value;
}

function saveSelectedProjectName(projectName: string): void {
  try {
    writeAppStorageValue('selectedProject', projectName);
  } catch (error: unknown) {
    console.warn('Could not save the selected project.', error);
  }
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

type WorkspaceSelectionModeT = 'none' | 'agent' | 'folder';

function workspaceSelectionMode(workspace: VscodeWorkspaceFolderT, selectedWorkspaceUris: readonly string[], selectedAgentUris: readonly string[]): WorkspaceSelectionModeT {
  if (selectedWorkspaceUris.includes(workspace.uri)) return 'folder';
  if (selectedAgentUris.includes(workspace.uri)) return 'agent';
  return 'none';
}

function findWorkspaceFolder(workspaces: readonly VscodeWorkspaceFolderT[], uri: string): VscodeWorkspaceFolderT | undefined {
  for (const workspace of workspaces) {
    if (workspace.uri === uri) return workspace;
    const nested: VscodeWorkspaceFolderT | undefined = findWorkspaceFolder(workspace.subfolders ?? [], uri);
    if (nested) return nested;
  }
  // UNTRUST-ALLOW-NULLISH: A missing workspace URI means there is no selected folder to update; callers use this absence to leave the selection unchanged.
  return undefined;
}

function workspaceFolderUris(workspaces: readonly VscodeWorkspaceFolderT[]): readonly string[] {
  return workspaces.flatMap((workspace: VscodeWorkspaceFolderT) : string | readonly string[] => [
    workspace.uri,
    ...workspaceFolderUris(workspace.subfolders ?? []),
  ]);
}

function workspaceSelectionIcon(mode: WorkspaceSelectionModeT): string {
  if (mode === 'agent') return '🤖';
  if (mode === 'folder') return '📁';
  return '☐';
}

function toggleSetEntry(current: ReadonlySet<string>, value: string): ReadonlySet<string> {
  const updated: Set<string> = new Set<string>(current);
  if (updated.has(value)) updated.delete(value);
  else updated.add(value);
  return updated;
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

// UNTRUST-ALLOW-NULLISH: React initializes DOM refs with null before mounting and resets them when unmounted, so component helpers must accept that framework-managed lifecycle state.
type EditorHostRefT = React.RefObject<HTMLDivElement | null>;
// UNTRUST-ALLOW-NULLISH: React initializes editor refs with null before mounting and clears them during teardown, so helper functions must model the framework-managed lifecycle state.
type EditorViewRefT = React.RefObject<EditorView | null>;

function executeEditorGoToClass(onGoToClass: (className: string) => void, activeView: EditorView): boolean {
  const line: ReturnType<EditorState['doc']['lineAt']> = activeView.state.doc.lineAt(activeView.state.selection.main.head);
  const className: string = line.text.trim();
  if (/^\s/.test(line.text) || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(className)) return false;
  onGoToClass(className);
  return true;
}

function handleEditorContextMenu(view: EditorView, setMemberMenu: React.Dispatch<React.SetStateAction<ClassContextMenuT>>, event: MouseEvent): void {
  // UNTRUST-ALLOW-NULLISH: CodeMirror returns null when the mouse point is outside the document; this handler ignores that event because no editor position can be resolved.
  const position: number | null = view.posAtCoords({ x: event.clientX, y: event.clientY });
  if (typeof position !== 'number') return;
  const line: string = view.state.doc.lineAt(position).text;
  if (!/^\s{2}\S/.test(line)) return;
  let className: string = '';
  const currentLineNumber: number = view.state.doc.lineAt(position).number;
  for (let lineNumber: number = currentLineNumber; lineNumber > 0; lineNumber--) {
    const candidate: string = view.state.doc.line(lineNumber).text;
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(candidate.trim()) && !/^\s/.test(candidate)) {
      className = candidate.trim();
      break;
    }
  }
  if (!className) return;
  event.preventDefault();
  setMemberMenu({
    status: 'open',
    className,
    x: event.clientX,
    y: event.clientY,
    memberTooltip: line.trim(),
  });
}

function disposeEditorView(editor: EditorViewRefT, view: EditorView, onContextMenu: (event: MouseEvent) => void): void {
  // UNTRUST-ALLOW-NULLISH: React uses null to represent a ref after unmount; clearing this editor ref prevents effects from dispatching to a destroyed view.
  editor.current = null;
  view.dom.removeEventListener('contextmenu', onContextMenu);
  view.destroy();
}

function setupEditorView(host: EditorHostRefT, editor: EditorViewRefT, selecting: React.RefObject<boolean>, initialText: string, onChange: (value: string) => void, onGoToClass: (className: string) => void, hiddenNames: (text: string) => readonly string[], setMemberMenu: React.Dispatch<React.SetStateAction<ClassContextMenuT>>): void | EffectCleanupT {
  if (!host.current) return;
  const goToClass = (activeView: EditorView): boolean => executeEditorGoToClass(onGoToClass, activeView);
  const view: EditorView = new EditorView({
    parent: host.current,
    state: EditorState.create({
      doc: initialText,
      extensions: [lineNumbers(), history(), keymap.of([
        { key: 'Ctrl-g', run: goToClass },
        ...historyKeymap,
      ]), dslHighlighting, dslErrorsFor(hiddenNames), dslErrorTooltip, EditorView.contentAttributes.of({ 'aria-label': 'Diagram text' }), EditorView.updateListener.of(update => { if (update.docChanged && !selecting.current) onChange(update.state.doc.toString()); })] }) });
  const onContextMenu = (event: MouseEvent): void => handleEditorContextMenu(view, setMemberMenu, event);
  view.dom.addEventListener('contextmenu', onContextMenu);
  editor.current = view;
  return (): void => disposeEditorView(editor, view, onContextMenu);
}

function synchronizeEditorSelection(editor: EditorViewRefT, selecting: React.RefObject<boolean>, selection: { revision: number; text: string }): void {
  if (!editor.current || selection.revision === 0) return;
  selecting.current = true;
  editor.current.dispatch({
    changes: {
      from: 0,
      to: editor.current.state.doc.length,
      insert: selection.text,
    },
    annotations: Transaction.addToHistory.of(false),
  });
  selecting.current = false;
}

function dismissEditorMemberMenu(host: EditorHostRefT, setMemberMenu: React.Dispatch<React.SetStateAction<ClassContextMenuT>>, event: Event): void {
  if (event instanceof KeyboardEvent && event.key !== 'Escape') return;
  if (event instanceof MouseEvent && event.target instanceof Node && host.current?.contains(event.target)) return;
  setMemberMenu({ status: 'closed' });
}

function removeEditorMemberMenuDismissal(dismiss: (event: Event) => void): void {
  window.removeEventListener('keydown', dismiss);
  window.removeEventListener('click', dismiss);
}

function setupEditorMemberMenuDismissal(memberMenu: ClassContextMenuT, host: EditorHostRefT, setMemberMenu: React.Dispatch<React.SetStateAction<ClassContextMenuT>>): void | EffectCleanupT {
  if (memberMenu.status !== 'open') return;
  const dismiss = (event: Event): void => dismissEditorMemberMenu(host, setMemberMenu, event);
  window.addEventListener('keydown', dismiss);
  window.addEventListener('click', dismiss);
  return (): void => removeEditorMemberMenuDismissal(dismiss);
}

function Editor({ initialText, onChange, onGoToClass, onAskAbout, selection, hiddenNames }: EditorProps) {
  // UNTRUST-ALLOW-NULLISH: React initializes DOM refs as null before mounting and clears them on unmount; this boundary is checked before any DOM access.
  const host: EditorHostRefT = useRef<HTMLDivElement>(null);
  // UNTRUST-ALLOW-NULLISH: The editor view does not exist until React mounts it and is destroyed during cleanup; callers check this reference before use.
  const editor: EditorViewRefT = useRef<EditorView>(null);
  const selecting: React.RefObject<boolean> = useRef<boolean>(false);
  const [memberMenu, setMemberMenu]: [ClassContextMenuT, React.Dispatch<React.SetStateAction<ClassContextMenuT>>] = useState<ClassContextMenuT>({ status: 'closed' });
  useEffect(() : void | EffectCleanupT => setupEditorView(host, editor, selecting, initialText, onChange, onGoToClass, hiddenNames, setMemberMenu), [initialText, onChange, onGoToClass, hiddenNames]);
  useEffect(() : void => synchronizeEditorSelection(editor, selecting, selection), [selection]);
  useEffect(() : void | EffectCleanupT => setupEditorMemberMenuDismissal(memberMenu, host, setMemberMenu), [memberMenu.status]);
  return <div className="editor" ref={host}>
    {memberMenu.status === 'open' ? <div className="class-context-menu" role="menu" aria-label="Text member actions" style={{ left: memberMenu.x, top: memberMenu.y }} onClick={(event: React.MouseEvent<HTMLDivElement>) => event.stopPropagation()}>
      <button type="button" role="menuitem" onClick={() => { onAskAbout(memberMenu.className, memberMenu.memberTooltip?.split(/[(:]/)[0]?.trim() ?? ''); setMemberMenu({ status: 'closed' }); }}>Ask about...</button>
    </div> : ''}
  </div>;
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
  left: number;
  top: number;
};

type VisibleClassTooltipT = Extract<ClassTooltipStateT, { visible: true }>;

interface EditorSelectionRequest {
  revision: number;
  text: string;
}

interface EditorProps {
  initialText: string;
  onChange: (value: string) => void;
  onGoToClass: (className: string) => void;
  onAskAbout: (className: string, memberName: string) => void;
  selection: EditorSelectionRequest;
  hiddenNames: (text: string) => readonly string[];
}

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

function graphClassTargets(name: string, visited: ReadonlySet<string> = new Set<string>()): string[] {
  if (visited.has(name)) return [];
  const model: Result<ClassDetails, Error> = Model.current.tryGetModel(name);
  if (!model.isOk() || model.value.state === 'deleted') return model.isOk() ? [] : [name];
  if (model.value.state !== 'alias') return [name];
  // UNTRUST-ALLOW-NULLISH: Alias classes may be incomplete while being edited; without an alias target there are no graph nodes to traverse.
  // UNTRUST-ALLOW-NULLISH: Alias classes may be incomplete while being edited; without a target type there are no graph nodes to traverse or display.
  if (model.value.aliasType === undefined) return [];
  const nextVisited: Set<string> = new Set<string>(visited);
  nextVisited.add(name);
  return graphTypeIdentifiers(model.value.aliasType).flatMap((target: string) : string | readonly string[] => graphClassTargets(target, nextVisited));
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

function Canvas({ diagram, partialRetention, visible, focusRequest, bridgeConnectionStatus, onConnect, onSelect, onEditChain, onAskAbout, onGetActualCode }: CanvasProps) {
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
      height: Math.max(700, 400 + (diagram.classes?.length ?? 0) * 200),
      gridSize: 20,
      drawGrid: true,
      interactive: false,
      cellViewNamespace: shapes,
      background: { color: '#f8fafc' } });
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
    source.position(50, 140); source.resize(rows.length === 0 ? 150 : 200, rows.length === 0 ? 30 : height);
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
      graphClassTargets(relation.target).forEach((target: string) => nodeNames.add(target));
    };
    diagram.targets.forEach(addRelationTarget);
    (diagram.classes ?? []).forEach((item: Diagram) => { item.targets.forEach(addRelationTarget); });
    nodeNames.delete(diagram.title);
    for (const className of Model.current.getClassNames()) {
      const classModel: Result<ClassDetails, Error> = Model.current.tryGetModel(className);
      if (!classModel.isOk() || classModel.value.state === 'deleted') continue;
      if (classModel.value.state === 'alias') {
        if (classModel.value.aliasType !== undefined) graphTypeIdentifiers(classModel.value.aliasType).forEach((target: string) => graphClassTargets(target).forEach((resolved: string) => nodeNames.add(resolved)));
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
        if (alias.isOk() && alias.value.aliasType !== undefined) graphTypeIdentifiers(alias.value.aliasType).forEach((target: string) => graphClassTargets(target).forEach((resolved: string) => nodeNames.add(resolved)));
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
      full.position(400 + (index % 2) * 250, 145 + Math.floor(index / 2) * 200); full.resize(200, Math.max(70, 54 + rows.length * 18));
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
    for (const owner of classes) {
      for (const relation of owner.targets) {
      const ownerNode: dia.Element | undefined = nodes.get(owner.title);
      if (!ownerNode) continue;
      const targets: dia.Element[] = graphClassTargets(relation.target).flatMap((name: string) : dia.Element | readonly dia.Element[] => {
        const target: dia.Element | undefined = nodes.get(name);
        return target ? [target] : [];
      });
      if (targets.length === 0) continue;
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
  }, [diagram, partialRetention, visible, focusRequest]);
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

interface DocumentState {
  shown: string[];
  validity: 'valid' | 'invalid';
}

function classBlocks(text: string): string[] {
  return text.split(/\n[ \t]*\n(?=[A-Za-z_][A-Za-z0-9_]*[ \t]*(?:\n|$))/).map((block: string) : string => block.trim()).filter((block: string) : unknown => Boolean(block));
}

function referencesPartialClass(name: string, text: string): boolean {
  const pattern: RegExp = new RegExp(`(?:\\:\\s*|\\(\\s*|,\\s*|^OWNS\\s+)${name}(?=[^A-Za-z0-9_]|$)`);
  return text.split(/\r?\n/).some((line: string) : unknown => pattern.test(line));
}

function hiddenClassTexts(shown: readonly string[], replacing: readonly string[], referenceText: string): string[] {
  const hidden: string[] = [];
  for (const className of Model.current.getClassNames()) {
    if (shown.includes(className) || replacing.includes(className)) continue;
    const classModel: Result<ClassDetails, Error> = Model.current.tryGetModel(className);
    if (!classModel.isOk() || classModel.value.state === 'deleted') continue;
    if (classModel.value.state === 'alias') continue;
    if (classModel.value.state === 'partial' && !referencesPartialClass(className, referenceText)) continue;
    hidden.push(Model.decompile(classModel.value));
  }
  return hidden;
}

function diagramWithModel(base: Diagram, referenceText: string): Diagram {
  const represented: Set<string> = new Set([base.title, ...(base.classes ?? []).map((item: Diagram) : string => item.title)]);
  const additional: Diagram[] = [];
  for (const className of Model.current.getClassNames()) {
    if (represented.has(className)) continue;
    const classModel: Result<ClassDetails, Error> = Model.current.tryGetModel(className);
    if (!classModel.isOk() || classModel.value.state === 'deleted') continue;
    if (classModel.value.state === 'partial' && !referencesPartialClass(className, referenceText)) continue;
    additional.push(classDetailsToDiagram(classModel.value));
  }
  const classes: Diagram[] = [...(base.classes ?? []), ...additional];
  return {
    title: base.title,
    members: base.members,
    targets: base.targets,
    classes,
  };
}

function diagramFromModel(preferredNames: readonly string[], referenceText: string): Diagram | undefined {
  const preferred: Set<string> = new Set(preferredNames);
  const orderedNames: string[] = [...preferredNames, ...Model.current.getClassNames().filter((name: string) : unknown => !preferred.has(name))];
  const details: ClassDetails[] = [];
  for (const className of orderedNames) {
    const classModel: Result<ClassDetails, Error> = Model.current.tryGetModel(className);
    if (!classModel.isOk() || classModel.value.state === 'deleted') continue;
    if (classModel.value.state === 'alias') continue;
    if (!preferred.has(className) && classModel.value.state === 'partial' && !referencesPartialClass(className, referenceText)) continue;
    details.push(classModel.value);
  }
  return classDetailsToDiagramSet(details);
}

interface WorkspaceProps {
  initialText: string;
  initial: Diagram | undefined;
  bridgeConnectionStatus: BridgeConnectionStatusT;
  onConnect: () => void;
  onAskAbout: (className: string, memberName: string) => void;
  onGetActualCode: (className: string, sourceFile: string) => Promise<string>; }
type WorkspacePropsT = WorkspaceProps;
function Workspace({ initialText, initial, bridgeConnectionStatus, onConnect, onAskAbout, onGetActualCode }: WorkspacePropsT) {
  const [diagram, setDiagram]: [Diagram | undefined, React.Dispatch<React.SetStateAction<Diagram | undefined>>] = useState<Diagram | undefined>(initial);
  const [partialRetention, setPartialRetention]: ['retain' | 'discard', React.Dispatch<React.SetStateAction<'retain' | 'discard'>>] = useState<'retain' | 'discard'>('discard');
  const [message, setMessage]: [string, React.Dispatch<React.SetStateAction<string>>] = useState('Diagram is up to date');
  const document: React.RefObject<DocumentState> = useRef<DocumentState>({ shown: initial ? [initial.title] : [], validity: 'valid' });
  const [visible, setVisible]: [string[], React.Dispatch<React.SetStateAction<string[]>>] = useState<string[]>(initial ? [initial.title] : []);
  const [diagramFullscreen, setDiagramFullscreen]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = useState<boolean>(false);
  const [editorPercent, setEditorPercent]: [number, React.Dispatch<React.SetStateAction<number>>] = useState<number>(loadEditorPercent);
  const [graphFocus, setGraphFocus]: [{ className: string; revision: number }, React.Dispatch<React.SetStateAction<{ className: string; revision: number }>>] = useState({ className: '', revision: 0 });
  const [selection, setSelection]: [{ revision: number; text: string }, React.Dispatch<React.SetStateAction<{ revision: number; text: string }>>] = useState({ revision: 0, text: initialText });
  // UNTRUST-ALLOW-NULLISH: React refs begin without a mounted element and return to that state after unmount; the resize handler checks the ref before reading its bounds.
  const workspaceElement: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
  const splitterDragging: React.RefObject<boolean> = useRef<boolean>(false);
  const renamedClasses: React.RefObject<Map<string, string>> = useRef<Map<string, string>>(new Map<string, string>());
  const hiddenNames: (text: string) => readonly string[] = useCallback(function findHiddenClassNames(text: string): readonly string[] {
    const hidden: string[] = [];
    for (const name of Model.current.getClassNames()) {
      if (document.current.shown.includes(name)) continue;
      const classModel: Result<ClassDetails, Error> = Model.current.tryGetModel(name);
      if (classModel.isOk() && classModel.value.state !== 'deleted' && !(classModel.value.state === 'partial' && referencesPartialClass(name, text))) hidden.push(name);
    }
    return hidden;
  }, []);
  function classText(className: string): string {
    const classModel: Result<ClassDetails, Error> = Model.current.tryGetModel(className);
    return classModel.isOk() ? Model.decompile(classModel.value) : className;
  }
  const change: (value: string) => void = useCallback(function update(value: string): void {
    const command: RegExpMatchArray | string[] = value.match(/^([A-Za-z_][A-Za-z0-9_]*)@[ \t]*$/m) ?? [];
    const requested: string = command.at(1) ?? '';
    if (requested && !document.current.shown.includes(requested)) {
      const requestedClass: Result<ClassDetails, Error> = Model.current.tryGetModel(requested);
      if (requestedClass.isOk()) {
        const expanded: string = value.replace(/^([A-Za-z_][A-Za-z0-9_]*)@[ \t]*$/m, Model.decompile(requestedClass.value));
        document.current.shown = [...document.current.shown, requested];
        update(expanded);
        setSelection((previous: { revision: number; text: string }) => ({ revision: previous.revision + 1, text: expanded }));
        return;
      }
    }
    if (!value.trim()) { document.current.validity = 'valid'; document.current.shown = []; setVisible([]); setMessage('Diagram is up to date'); return; }
    const result: ParseResultT = parseDiagram(value);
    if (!result.ok) {
      document.current.validity = 'invalid';
      if (result.diagram) {
        const projected: string[] = [...hiddenClassTexts(document.current.shown, [], value), value];
        const partial: ParseResultT = parseDiagram(projected.join('\n\n'));
        if (!partial.ok && partial.diagram) { setDiagram(diagramWithModel(partial.diagram, value)); setPartialRetention(partial.partialRetention ?? result.partialRetention ?? 'discard'); setMessage(partial.message); }
        else setMessage(`${result.message} Showing the last valid diagram.`);
      } else setMessage(`${result.message} Showing the last valid diagram.`);
      return;
    }
    const blocks: string[] = classBlocks(value);
    const names: string[] = [result.diagram.title, ...(result.diagram.classes ?? []).map((item: Diagram) : string => item.title)];
    const old: DocumentState = document.current;
    const existingNamesBeforeUpdate: ReadonlySet<string> = new Set<string>(Model.current.getClassNames());
    let nameConflicts: boolean = false;
    for (const name of names) {
      if (old.shown.includes(name)) continue;
      let isRenameBack: boolean = false;
      for (const [index, previousName] of old.shown.entries()) {
        if (names.at(index) === name && renamedClasses.current.get(previousName) === name) isRenameBack = true;
      }
      if (isRenameBack) continue;
      const existing: Result<ClassDetails, Error> = Model.current.tryGetModel(name);
      if (existing.isOk() && !(existing.value.state === 'partial' && referencesPartialClass(name, value))) nameConflicts = true;
    }
    if (nameConflicts) { document.current.validity = 'invalid'; setMessage('A hidden class already has that name. Showing the last valid diagram.'); return; }
    const modelUpdates: ClassDetails[] = [];
    for (const block of blocks) {
      const parsed: ClassDetails | Error = Model.parse(block);
      if (parsed instanceof Error) logAndThrow(parsed);
      modelUpdates.push(parsed);
    }
    Model.current.updateClasses(modelUpdates);
    for (const [index, previousName] of old.shown.entries()) {
      const nextName: string | undefined = names.at(index);
      if (!nextName || previousName === nextName) continue;
      if (renamedClasses.current.get(previousName) === nextName) {
        Model.current.markDeleted(previousName);
        renamedClasses.current.delete(previousName);
      } else if (!existingNamesBeforeUpdate.has(nextName)) renamedClasses.current.set(nextName, previousName);
    }
    const fullText: string = [...hiddenClassTexts(old.shown, names, value), value].join('\n\n');
    const full: ParseResultT = parseDiagram(fullText);
    const updatedDiagram: Diagram | undefined = full.ok ? full.diagram : diagramFromModel(names, value);
    if (!updatedDiagram) { document.current.validity = 'invalid'; setMessage('The updated class model is empty. Showing the last valid diagram.'); return; }
    document.current = { shown: names, validity: 'valid' };
    setVisible(names); setDiagram(updatedDiagram); setPartialRetention('discard'); setMessage('Diagram is up to date');
  }, []);
  function select(name: string, exclusive: boolean): void {
    if (document.current.validity === 'invalid') { setMessage('Correct the current text before changing the visible classes.'); return; }
    let shown: string[];
    if (exclusive) shown = [name];
    else if (document.current.shown.includes(name)) shown = document.current.shown.filter((item: string) : unknown => item !== name);
    else shown = [...document.current.shown, name];
    document.current.shown = shown;
    setVisible(shown);
    setSelection((previous: { revision: number; text: string }) => ({
      revision: previous.revision + 1,
      text: exclusive ? classText(name) : shown.map(classText).join('\n\n') }));
  }
  function editChain(rootName: string): void {
    const ordered: readonly ClassDetails[] = Model.current.getClassChain(rootName);
    if (ordered.length === 0) return;
    const orderedNames: string[] = ordered.map((details: ClassDetails) : string => details.name);
    document.current = { shown: orderedNames, validity: 'valid' };
    setVisible(orderedNames);
    setMessage('Diagram is up to date');
    setSelection((previous: { revision: number; text: string }) => ({
      revision: previous.revision + 1,
      text: orderedNames.map(classText).join('\n\n'),
    }));
  }
  function updateEditorPercent(clientX: number): void {
    // UNTRUST-ALLOW-NULLISH: The workspace ref is empty until its section mounts and may clear during unmount; ignore pointer input outside that mounted lifetime.
    const bounds: DOMRect | undefined = workspaceElement.current?.getBoundingClientRect() ?? undefined;
    if (!bounds) return;
    const dividerWidth: number = 12;
    const horizontalPadding: number = 44;
    const availableWidth: number = bounds.width - horizontalPadding - dividerWidth;
    const ratio: number = ((clientX - bounds.left - horizontalPadding / 2 - dividerWidth / 2) / availableWidth) * 100;
    setEditorPercent(Math.max(20, Math.min(80, ratio)));
  }
  function beginPanelResize(event: React.PointerEvent<HTMLDivElement>): void {
    if (event.button !== 0) return;
    splitterDragging.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }
  function movePanelResize(event: React.PointerEvent<HTMLDivElement>): void {
    if (splitterDragging.current) updateEditorPercent(event.clientX);
  }
  function endPanelResize(): void {
    splitterDragging.current = false;
  }
  function resizeFromKeyboard(event: React.KeyboardEvent<HTMLDivElement>): void {
    const amount: number = event.shiftKey ? 5 : 2;
    if (event.key === 'ArrowLeft') setEditorPercent((previous: number) => Math.max(20, previous - amount));
    else if (event.key === 'ArrowRight') setEditorPercent((previous: number) => Math.min(80, previous + amount));
    else return;
    event.preventDefault();
  }
  const workspaceStyle: React.CSSProperties = {
    gridTemplateColumns: `minmax(0, ${editorPercent}fr) 12px minmax(0, ${100 - editorPercent}fr)`,
  };
  useEffect(function installWorkspaceModelTestHook(): EffectCleanupT | void {
    if (!import.meta.env.DEV) return;
    const selectClassHook = (name: string) : void => {
      if (Model.current.tryGetModel(name).isErr()) logAndThrow(new Error('Unknown class.'));
      select(name, true);
    };
    const getSelectionHook = () : string[] => [...document.current.shown];
    const tryGetModelHook = (name: string) : Result<ClassDetails, Error> => Model.current.tryGetModel(name);
    const getClassChainHook = (name: string) : readonly ClassDetails[] => Model.current.getClassChain(name);
    if (window.__app) {
      window.__app.selectClass = selectClassHook;
      window.__app.getSelection = getSelectionHook;
      window.__app.tryGetModel = tryGetModelHook;
      window.__app.getClassChain = getClassChainHook;
    } else {
      window.__app = {
        selectClass: selectClassHook,
        getSelection: getSelectionHook,
        tryGetModel: tryGetModelHook,
        getClassChain: getClassChainHook,
      };
    }
    return function removeWorkspaceModelTestHook(): void {
      if (!window.__app) return;
      delete window.__app.selectClass;
      delete window.__app.getSelection;
      delete window.__app.tryGetModel;
      delete window.__app.getClassChain;
      if (Object.keys(window.__app).length === 0) delete window.__app;
    };
  });
  useEffect(() => saveEditorPercent(editorPercent), [editorPercent]);
  return (
    <section
      className="workspace workspace-resizable"
      ref={workspaceElement}
      style={workspaceStyle}
    >
      <section className="pane text-pane">
        <div className="pane-heading pane-heading-trimmed">
          <div className="pane-title-row">
            <h1>Text editor</h1>
            <p className="hint">Edit the DSL to update the diagram.</p>
          </div>
        </div>
        <Editor
          initialText={initialText}
          onChange={change}
          onGoToClass={(className: string) => setGraphFocus((previous: { className: string; revision: number }) => ({ className, revision: previous.revision + 1 }))}
          onAskAbout={onAskAbout}
          selection={selection}
          hiddenNames={hiddenNames}
        />
        <div className="status" aria-live="polite">
          <span className="dot" />{message}
        </div>
      </section>
      <div
        className="panel-splitter"
        role="separator"
        aria-label="Resize text editor and diagram panels"
        aria-orientation="vertical"
        aria-valuemin={20}
        aria-valuemax={80}
        aria-valuenow={Math.round(editorPercent)}
        tabIndex={0}
        onPointerDown={beginPanelResize}
        onPointerMove={movePanelResize}
        onPointerUp={endPanelResize}
        onPointerCancel={endPanelResize}
        onLostPointerCapture={endPanelResize}
        onKeyDown={resizeFromKeyboard}
      />
      <section className={diagramFullscreen ? 'pane graph-pane graph-pane-fullscreen' : 'pane graph-pane'}>
        <div className="pane-heading pane-heading-trimmed graph-pane-heading">
          <div className="pane-title-row">
            <h2>Diagram canvas</h2>
            <p className="hint">Updates as you edit.</p>
          </div>
          <button
            type="button"
            className="diagram-toggle"
            aria-label={diagramFullscreen ? 'Exit full screen diagram' : 'Expand diagram to full screen'}
            aria-pressed={diagramFullscreen}
            onClick={() => setDiagramFullscreen((previous: boolean) => !previous)}
          >
            [ ]
          </button>
        </div>
        {diagram ? <Canvas
          diagram={diagram}
          partialRetention={partialRetention}
          visible={visible}
          focusRequest={graphFocus}
          bridgeConnectionStatus={bridgeConnectionStatus}
          onConnect={onConnect}
          onSelect={select}
          onEditChain={editChain}
          onAskAbout={onAskAbout}
          onGetActualCode={onGetActualCode}
        /> : <div className="canvas-shell"><div className="canvas" role="img" aria-label="Empty diagram canvas" /></div>}
      </section>
    </section>
  );
}

interface LoadedState {
  status: 'ready';
  text: string;
  diagram: Diagram | undefined;
}
type LoadedStateT = LoadedState;
type LoadStateT = { status: 'loading' } | { status: 'error' } | LoadedStateT;
type TestsLoadStateT = { status: 'loading' } | { status: 'error' } | { status: 'ready'; tests: readonly TestCaseDetails[] };
type ModeT = 'classes' | 'tests' | 'semantics';

interface TopbarProps {
  mode: ModeT;
  showProjectSettings: ProjectSettingsDialogStatusT;
  onModeChange: (mode: ModeT) => void;
  chatState: ChatPanelStateT;
  onChatToggle: () => void;
  projectName: string;
  projects: readonly string[];
  onProjectChange: (projectName: string) => void;
  onNewProject: () => void;
  onProjectSettings: () => void;
}
type TopbarPropsT = TopbarProps;

function Topbar({ mode, showProjectSettings, onModeChange, chatState, onChatToggle, projectName, projects, onProjectChange, onNewProject, onProjectSettings }: TopbarPropsT) {
  return <header className="topbar">
    <div className="brand"><span className="mark">◇</span><strong>cod<span>AI</span>gram</strong></div>
    <div className="subtitle">Think in text. See the structure.</div>
    <nav className="mode-tabs" aria-label="Workspace mode">
      <button type="button" role="tab" aria-selected={mode === 'classes'} className={mode === 'classes' ? 'mode-tab selected' : 'mode-tab'} onClick={() => onModeChange('classes')}>Classes</button>
      <button type="button" role="tab" aria-selected={mode === 'tests'} className={mode === 'tests' ? 'mode-tab selected' : 'mode-tab'} onClick={() => onModeChange('tests')}>Tests</button>
      <button type="button" role="tab" aria-selected={mode === 'semantics'} className={mode === 'semantics' ? 'mode-tab selected' : 'mode-tab'} onClick={() => onModeChange('semantics')}>Semantics</button>
    </nav>
    <div className="badge">EARLY PREVIEW</div>
    <div className="project-switcher">
      <div className="project-selector-label">
        <select
          aria-label="Current project"
          className="project-selector"
          value={projects.length === 0 ? '' : projectName}
          onChange={(event: React.ChangeEvent<HTMLSelectElement>) => {
            if (event.currentTarget.value === NEW_PROJECT_OPTION) onNewProject();
            else onProjectChange(event.currentTarget.value);
          }}
        >
          {projects.map((name: string) : ReactElement => <option key={name} value={name}>{name}</option>)}
          <option value={NEW_PROJECT_OPTION}>New project</option>
        </select>
        {projects.length === 0 ? <span className="project-no-project-label">NO PROJECT</span> : ''}
        {showProjectSettings === 'open' ? <button type="button" className="project-settings-button" aria-label="Project settings" title="Project settings" onClick={onProjectSettings}>⚙️</button> : ''}
      </div>
      {projectName.length > 40 ? <span className="project-name-tooltip" role="tooltip">{projectName}</span> : ''}
    </div>
    <button type="button" className="chat-panel-toggle" aria-label="Toggle chat panel" aria-expanded={chatState === 'open'} onClick={onChatToggle}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M4 14h16v6H4z" />
        <path d="M4 14h16" />
      </svg>
    </button>
  </header>;
}

function ChatPanel({ onClose, bridgeConnectionStatus, onConnect, onSend, askAboutHeader }: ChatPanelProps) {
  const [draft, setDraft]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');
  const [messages, setMessages]: [readonly ChatMessageT[], React.Dispatch<React.SetStateAction<readonly ChatMessageT[]>>] = useState<readonly ChatMessageT[]>([]);
  const [sending, setSending]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = useState<boolean>(false);
  const [sendError, setSendError]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');

  async function sendPrompt(): Promise<void> {
    const prompt: string = draft.trim();
    if (bridgeConnectionStatus !== 'connected' || prompt.length === 0 || sending) return;
    setMessages((current: readonly ChatMessageT[]) => [...current, { role: 'user', text: prompt }]);
    setDraft('');
    setSendError('');
    setSending(true);
    try {
      const response: string = await onSend(prompt);
      setMessages((current: readonly ChatMessageT[]) => [...current, { role: 'assistant', text: response }]);
    } catch (error: unknown) {
      console.error(`[${new Date().toISOString()}] Chat prompt failed through the VS Code bridge.`, error);
      setSendError(error instanceof Error ? error.message : 'The VS Code bridge could not answer the prompt.');
    } finally {
      setSending(false);
    }
  }

  return (
    <aside className="chat-panel" aria-label="Chat panel">
      <div className="chat-panel-heading">
        <h2>{askAboutHeader ?? 'Chat'}</h2>
        <button type="button" aria-label="Close chat panel" onClick={onClose}>x</button>
      </div>
      <div className="chat-transcript" role="log" aria-live="polite">
        <p>Ask a question about the current diagram.</p>
        {messages.map((message: ChatMessageT, index: number) : ReactElement => <p key={`${message.role}-${index}`} data-chat-role={message.role}>{message.text}</p>)}
        {sendError ? <p role="alert">{sendError}</p> : ''}
      </div>
      <div className="chat-composer">
        <label className="visually-hidden" htmlFor="chat-message">Message</label>
        <textarea id="chat-message" aria-label="Message" placeholder="Write a message..." value={draft} onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => setDraft(event.currentTarget.value)} />
        <button type="button" disabled={bridgeConnectionStatus !== 'connected' || draft.trim().length === 0 || sending} onClick={() => { void sendPrompt(); }}>Send</button>
      </div>
      {bridgeConnectionStatus !== 'connected' ? <p className="chat-connect-required"><span>You must connect to vscode first</span> <button type="button" onClick={onConnect}>Connect</button></p> : ''}
    </aside>
  );
}

function NewProjectDialog({ onCancel, onCreate }: NewProjectDialogProps) {
  const [projectName, setProjectName]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');
  const [errorMessage, setErrorMessage]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');
  async function create(): Promise<void> {
    try {
      await onCreate(projectName.trim());
    } catch (error: unknown) {
      console.error('Project creation failed', error);
      setErrorMessage('Could not create project. Check the name and try again.');
    }
  }
  return <div className="project-dialog-backdrop">
    <section className="project-dialog" role="dialog" aria-modal="true" aria-labelledby="new-project-title" aria-describedby="new-project-help">
      <h2 id="new-project-title">New project</h2>
      <p id="new-project-help">Enter a name for the new project.</p>
      <label htmlFor="new-project-name">Project name</label>
      <input
        id="new-project-name"
        autoFocus
        value={projectName}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setProjectName(event.currentTarget.value)}
      />
      {errorMessage ? <p role="alert">{errorMessage}</p> : ''}
      <div className="project-dialog-actions">
        <button type="button" className="project-dialog-create" disabled={projectName.trim().length === 0} onClick={create}>Create</button>
        <button type="button" className="project-dialog-cancel" onClick={onCancel}>Cancel</button>
      </div>
    </section>
  </div>;
}

function VscodeWorkspaceList({ folders, depth, selectedWorkspaceUris, selectedAgentUris, expandedUris, onExpandedToggle, onSelectionErrorClear, onWorkspaceToggle, onWorkspaceCycle }: VscodeWorkspaceListProps): ReactElement {
  const rows: ReactElement[] = [];
  for (const workspace of folders) {
    rows.push(<VscodeWorkspaceRow
      key={`${workspace.index}:${workspace.uri}`}
      workspace={workspace}
      depth={depth}
      selectedWorkspaceUris={selectedWorkspaceUris}
      selectedAgentUris={selectedAgentUris}
      expandedUris={expandedUris}
      onExpandedToggle={onExpandedToggle}
      onSelectionErrorClear={onSelectionErrorClear}
      onWorkspaceToggle={onWorkspaceToggle}
      onWorkspaceCycle={onWorkspaceCycle}
    />);
  }
  return <ul className={depth === 0 ? 'vscode-workspace-list' : 'vscode-workspace-subfolders'}>{rows}</ul>;
}

function VscodeWorkspaceRow({ workspace, depth, selectedWorkspaceUris, selectedAgentUris, expandedUris, onExpandedToggle, onSelectionErrorClear, onWorkspaceToggle, onWorkspaceCycle }: VscodeWorkspaceRowProps): ReactElement {
  const mode: WorkspaceSelectionModeT = workspaceSelectionMode(workspace, selectedWorkspaceUris, selectedAgentUris);
  const displayName: string = workspaceFolderDisplayName(workspace.name);
  const selected: boolean = mode === 'folder';
  const subfolders: readonly VscodeWorkspaceFolderT[] = workspace.subfolders ?? [];
  const descendantUris: readonly string[] = workspaceFolderUris(subfolders);
  const selectedUriSet: ReadonlySet<string> = new Set<string>([...selectedWorkspaceUris, ...selectedAgentUris]);
  const selectedDescendantCount: number = descendantUris.filter((uri: string) : unknown => selectedUriSet.has(uri)).length;
  const hasPartiallySelectedDescendants: boolean = selectedDescendantCount > 0 && selectedDescendantCount < descendantUris.length;
  const hasSubfolders: boolean = subfolders.length > 0;
  const expanded: boolean = expandedUris.has(workspace.uri);
  return <li>
    <div className="vscode-workspace-row" style={{ paddingLeft: `${String(depth * 18)}px` }}>
      {hasSubfolders && <button
        type="button"
        className="vscode-workspace-expander"
        aria-label={`${expanded ? 'Collapse' : 'Expand'} subfolders for ${displayName}`}
        aria-expanded={expanded}
        onClick={() => onExpandedToggle(workspace.uri)}
      >{expanded ? 'â–¾' : 'â–¸'}</button>}
      {!hasSubfolders && <span className="vscode-workspace-expander-placeholder" aria-hidden="true" />}
      <label><i className="workspace-selection-icon" aria-hidden="true">{workspaceSelectionIcon(mode)}</i><input
        type="checkbox"
        aria-label={displayName}
        checked={selected}
        onChange={() => { onSelectionErrorClear(); onWorkspaceToggle(workspace.uri); }}
      /><button type="button" className="workspace-selection-cycle" aria-label={`Cycle selection for ${displayName}`} onClick={() => { onSelectionErrorClear(); onWorkspaceCycle(workspace.uri); }}><strong>{displayName}</strong></button>{hasPartiallySelectedDescendants ? <span className="workspace-selection-partial" role="img" aria-label="Some subfolders selected">{ '\u{1F4C1}' }</span> : ''}</label>
    </div>
    <span className="vscode-workspace-path">{workspaceFolderDisplayPath(workspace.uri, workspace.name)}</span>
    {hasSubfolders && expanded ? <VscodeWorkspaceList
      folders={subfolders}
      depth={depth + 1}
      selectedWorkspaceUris={selectedWorkspaceUris}
      selectedAgentUris={selectedAgentUris}
      expandedUris={expandedUris}
      onExpandedToggle={onExpandedToggle}
      onSelectionErrorClear={onSelectionErrorClear}
      onWorkspaceToggle={onWorkspaceToggle}
      onWorkspaceCycle={onWorkspaceCycle}
    /> : ''}
  </li>;
}

function VscodeBridgeSettingsDialog({
  connectionStatus,
  requestStatus,
  connectionUrl,
  workspaces,
  selectedWorkspaceUris,
  selectedAgentUris,
  errorMessage,
  onCancel,
  onConnectionUrlChange,
  onWorkspaceToggle,
  onWorkspaceCycle,
  onConnect,
}: VscodeBridgeSettingsDialogProps) {
  const [expandedUris, setExpandedUris]: [ReadonlySet<string>, React.Dispatch<React.SetStateAction<ReadonlySet<string>>>] = useState<ReadonlySet<string>>(new Set<string>());
  const [selectionError, setSelectionError]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');
  function closeSettings(): void {
    if (connectionStatus === 'connected' && workspaceFolderUris(workspaces).length > 0 && selectedWorkspaceUris.length === 0) {
      setSelectionError('Select at least one workspace folder before closing.');
      return;
    }
    onCancel();
  }
  useEffect(function installVscodeSettingsEscapeListener(): EffectCleanupT {
    function closeOnEscape(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeSettings();
    }
    window.addEventListener('keydown', closeOnEscape);
    return function removeVscodeSettingsEscapeListener(): void { window.removeEventListener('keydown', closeOnEscape); };
  }, [closeSettings]);
  function toggleExpanded(uri: string): void {
    setExpandedUris((current: ReadonlySet<string>) => toggleSetEntry(current, uri));
  }
  function submitBridgeLink(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (requestStatus !== 'connecting' && connectionUrl.trim().length > 0) onConnect();
  }
  return <div className="project-dialog-backdrop">
    <section className="project-dialog vscode-bridge-dialog" role="dialog" aria-modal="true" aria-labelledby="vscode-bridge-title">
      <div className="vscode-bridge-heading">
        <h2 id="vscode-bridge-title">VS Code workspaces</h2>
      <button type="button" aria-label="Close VS Code bridge settings" onClick={closeSettings}>×</button>
      </div>
      {connectionStatus === 'connected' && <section aria-label="Available VS Code workspaces">
        {selectionError && <p role="alert" className="vscode-workspace-error">{selectionError}</p>}
        {workspaces.length > 0 && <VscodeWorkspaceList
          folders={workspaces}
          depth={0}
          selectedWorkspaceUris={selectedWorkspaceUris}
          selectedAgentUris={selectedAgentUris}
          expandedUris={expandedUris}
          onExpandedToggle={toggleExpanded}
          onSelectionErrorClear={() => setSelectionError('')}
          onWorkspaceToggle={onWorkspaceToggle}
          onWorkspaceCycle={onWorkspaceCycle}
        />}
        {workspaces.length === 0 && <p className="vscode-workspace-empty">No workspace folders are open in VS Code.</p>}
      </section>}
      {connectionStatus !== 'connected' && <form className="vscode-bridge-connect-form" onSubmit={submitBridgeLink}>
        <label htmlFor="vscode-bridge-link">VS Code bridge link</label>
        <input
          id="vscode-bridge-link"
          aria-label="VS Code bridge link"
          autoFocus
          value={connectionUrl}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => onConnectionUrlChange(event.currentTarget.value)}
          placeholder="Paste the link copied from VS Code"
        />
        {errorMessage ? <p role="alert">{errorMessage}</p> : ''}
        <div className="project-dialog-actions">
          <button type="submit" className="project-dialog-create" disabled={requestStatus === 'connecting' || connectionUrl.trim().length === 0}>{requestStatus === 'connecting' ? 'Connecting…' : 'Connect'}</button>
          <button type="button" className="project-dialog-cancel" onClick={onCancel}>Close</button>
        </div>
      </form>}
    </section>
  </div>;
}

type SelectedTestStateT = { status: 'unselected' } | { status: 'selected'; test: TestCaseDetails };

function TestCaseView({ test, selectionState, onSelectTest }: TestCaseViewProps): ReactElement {
  function selectTest(): void { onSelectTest(test); }
  return <li className="test-case">
    <button type="button" aria-pressed={selectionState === 'selected'} onClick={selectTest}>
      <span>{test.name}</span>
      <small>{test.description}</small>
    </button>
  </li>;
}

function TestGroupView({ groupName, tests, selectedIdentity, onSelectTest }: TestGroupViewProps): ReactElement {
  const testViews: ReactElement[] = [];
  for (const test of tests) {
    const identity: string = `${test.group}.${test.name}`;
    testViews.push(<TestCaseView
      key={identity}
      test={test}
      selectionState={selectedIdentity === identity ? 'selected' : 'not-selected'}
      onSelectTest={onSelectTest}
    />);
  }
  return <li className="test-group">
    <span className="tree-group-label">{groupName}</span>
    <ul>{testViews}</ul>
  </li>;
}

function TestsWorkspace({ tests, flowState, onSelectTest, onConnect }: TestsWorkspaceProps) {
  const [selectedTest, setSelectedTest]: [SelectedTestStateT, React.Dispatch<React.SetStateAction<SelectedTestStateT>>] = useState<SelectedTestStateT>({ status: 'unselected' });
  const byGroup: Map<string, TestCaseDetails[]> = new Map<string, TestCaseDetails[]>();
  for (const test of tests) {
    const group: TestCaseDetails[] = byGroup.get(test.group) ?? [];
    group.push(test);
    byGroup.set(test.group, group);
  }
  const selectedIdentity: string = selectedTest.status === 'selected'
    ? `${selectedTest.test.group}.${selectedTest.test.name}`
    : '';
  const flowStateIdentity: string = flowState.status === 'idle' ? '' : flowState.identity;
  function renderSelectedFlow(): React.ReactNode {
    if (flowState.status === 'ready' && flowState.identity === selectedIdentity) return <SequenceDiagram flow={flowState.flow} identity={selectedIdentity} />;
    if (selectedTest.status === 'unselected') return <div className="tests-placeholder" role="status">Select a test to view its sequence diagram.</div>;
    if (flowStateIdentity !== selectedIdentity) return <div className="tests-placeholder" role="status">Loading generated test flow…</div>;
    if (flowState.status === 'unavailable') {
      const needsBridgeConnection: boolean = flowState.reason === 'Connect to the VS Code bridge and select the workspace containing this test flow.';
      return <div className="tests-placeholder" role="status"><span>{flowState.reason}</span>{needsBridgeConnection && <button type="button" onClick={onConnect}>Enter VS Code bridge link</button>}</div>;
    }
    if (flowState.status === 'error') return <div className="tests-placeholder" role="alert">{flowState.reason}</div>;
    return <div className="tests-placeholder" role="status">Loading generated test flow…</div>;
  }
  const groupViews: ReactElement[] = [];
  for (const [groupName, groupTests] of byGroup.entries()) {
    groupViews.push(<TestGroupView
      key={groupName}
      groupName={groupName}
      tests={groupTests}
      selectedIdentity={selectedIdentity}
      onSelectTest={selectTestFromTree}
    />);
  }
  function selectTestFromTree(test: TestCaseDetails): void {
    setSelectedTest({ status: 'selected', test });
    onSelectTest(test);
  }
  return <section className="workspace">
    <section className="pane tests-pane">
      <div className="pane-heading">
        <div><span className="eyebrow">INVENTORY</span><h1>Tests</h1></div>
        <span className="file-badge">{tests.length} CASES</span>
      </div>
      <p className="hint">Tests discovered from the project server source.</p>
      <nav className="tests-tree" aria-label="Tests inventory">
        <ul className="tests-tree-root">
          {groupViews}
        </ul>
      </nav>
    </section>
    <section className="pane graph-pane tests-preview">
      <div className="pane-heading"><h2>{selectedIdentity || 'Test flow'}</h2></div>
      {renderSelectedFlow()}
    </section>
  </section>;
}

type SequenceMessageDirectionT = 'left' | 'right';
interface SequenceDiagramProps {
  readonly flow: TestFlow;
  readonly identity: string;
}

function SequenceDiagram({ flow, identity }: SequenceDiagramProps): ReactElement {
  const diagram: TestSequenceDiagramT = buildSequenceDiagram(flow);
  if (diagram.messages.length === 0) return <div className="tests-placeholder" role="status">No calls were recorded for this test.</div>;
  const participantIndexes: Map<string, number> = new Map<string, number>(diagram.participants.map((participant: string, index: number) : [string, number] => [participant, index]));
  const gridStyle: React.CSSProperties = {
    gridTemplateColumns: `repeat(${diagram.participants.length}, minmax(160px, 1fr))`,
    gridTemplateRows: `auto repeat(${diagram.messages.length}, 84px)`,
  };
  const participantElements: ReactElement[] = [];
  const lifelineElements: ReactElement[] = [];
  const accessibleParticipantElements: ReactElement[] = [];
  for (const [index, participant] of diagram.participants.entries()) {
    participantElements.push(<div className="test-sequence-participant" role="listitem" data-participant={participant} key={participant} style={{ gridColumn: index + 1, gridRow: 1 }}>
      <strong>{participant}</strong>
    </div>);
    lifelineElements.push(<span
      aria-hidden="true"
      className="test-sequence-lifeline"
      data-participant={participant}
      key={`lifeline:${participant}`}
      style={{
        gridColumn: index + 1,
        gridRow: `2 / ${diagram.messages.length + 2}`,
      }}
    />);
    accessibleParticipantElements.push(<li key={`accessible:${participant}`}>{participant}</li>);
  }
  const messageElements: ReactElement[] = [];
  const accessibleMessageElements: ReactElement[] = [];
  for (const [index, message] of diagram.messages.entries()) {
    if (message.kind === 'assertion') {
      messageElements.push(<div
        className="sequence-assertion-box"
        data-kind="assertion"
        key={`assertion:${index}`}
        style={{ gridColumn: '1 / -1', gridRow: index + 2 }}
      >{message.label}</div>);
      accessibleMessageElements.push(<li key={`accessible:assertion:${index}`}>{sequenceMessageText(message)}</li>);
      continue;
    }
    if (message.kind === 'resume') {
      message.participants?.forEach((participant: string) => {
        const participantIndex: number = participantIndexes.get(participant) ?? 0;
        messageElements.push(<strong
          aria-hidden="true"
          className="sequence-resume-participant"
          data-participant={participant}
          key={`resume:${index}:${participant}`}
          style={{ gridColumn: participantIndex + 1, gridRow: index + 2 }}
        >{participant}</strong>);
      });
      accessibleMessageElements.push(<li key={`accessible:resume:${index}`}>{sequenceMessageText(message)}</li>);
      continue;
    }
    const fromIndex: number = participantIndexes.get(message.from) ?? 0;
    const toIndex: number = participantIndexes.get(message.to) ?? 0;
    const isSelfCall: boolean = fromIndex === toIndex;
    const direction: SequenceMessageDirectionT = fromIndex <= toIndex ? 'right' : 'left';
    const startColumn: number = Math.min(fromIndex, toIndex) + 1;
    const endColumn: number = Math.max(fromIndex, toIndex) + 2;
    const span: number = Math.abs(toIndex - fromIndex) + 1;
    const messageStyle: React.CSSProperties & { readonly '--sequence-column-inset': string } = {
      gridColumn: `${startColumn} / ${endColumn}`,
      gridRow: index + 2,
      '--sequence-column-inset': `${String(50 / span)}%`,
    };
    messageElements.push(<div
      className={`sequence-message${isSelfCall ? ' self-call' : ''}`}
      data-from={message.from}
      data-to={message.to}
      data-kind={message.kind}
      key={`${index}:${message.from}:${message.to}`}
      style={messageStyle}
    >
      <span aria-hidden="true" className={`sequence-message-arrow ${direction}${message.kind === 'recursive' ? ' recursive' : ''}${message.kind === 'return' ? ' return' : ''}`} />
      <strong className="sequence-message-label">{message.label}</strong>
    </div>);
    accessibleMessageElements.push(<li key={`accessible:${index}:${message.from}:${message.to}`}>
      {sequenceMessageText(message)}
    </li>);
  }
  return <figure className="test-sequence-diagram" aria-label={`Sequence diagram for ${identity}`}>
    <div className="test-sequence-grid" style={gridStyle} aria-hidden="true">
      {participantElements}
      {lifelineElements}
      {messageElements}
    </div>
    <div className="visually-hidden">
      <ul aria-label="Participants">
        {accessibleParticipantElements}
      </ul>
      <ol aria-label="Call sequence">
        {accessibleMessageElements}
      </ol>
    </div>
  </figure>;
}
function SemanticsWorkspace() {
  return <section className="semantics-page" aria-labelledby="semantics-page-title">
    <h1 id="semantics-page-title" className="semantics-page-heading">Semantics</h1>
    <section className="workspace semantics-workspace" aria-label="Semantics panes">
      <section className="pane semantics-pane semantics-glossary-pane" aria-labelledby="semantics-glossary-title">
        <div className="pane-heading">
          <h2 id="semantics-glossary-title">Glossary</h2>
        </div>
        <div className="semantics-content">Glossary entries will appear here.</div>
      </section>
      <section className="pane semantics-pane semantics-references-pane" aria-labelledby="semantics-references-title">
        <div className="pane-heading">
          <h2 id="semantics-references-title">References</h2>
        </div>
        <div className="semantics-content">Semantic references will appear here.</div>
      </section>
    </section>
  </section>;
}

function App() {
  const [state, setState]: [LoadStateT, React.Dispatch<React.SetStateAction<LoadStateT>>] = useState<LoadStateT>({ status: 'loading' });
  const [testsState, setTestsState]: [TestsLoadStateT, React.Dispatch<React.SetStateAction<TestsLoadStateT>>] = useState<TestsLoadStateT>({ status: 'loading' });
  const [testFlowState, setTestFlowState]: [TestFlowLoadStateT, React.Dispatch<React.SetStateAction<TestFlowLoadStateT>>] = useState<TestFlowLoadStateT>({ status: 'idle' });
  const [mode, setMode]: [ModeT, React.Dispatch<React.SetStateAction<ModeT>>] = useState<ModeT>('classes');
  const [chatState, setChatState]: [ChatPanelStateT, React.Dispatch<React.SetStateAction<ChatPanelStateT>>] = useState<ChatPanelStateT>('closed');
    const [askAboutHeader, setAskAboutHeader]: [React.ReactNode, React.Dispatch<React.SetStateAction<React.ReactNode>>] = useState<React.ReactNode>('');
  const [askAboutContext, setAskAboutContext]: [RelatedPromptContextT, React.Dispatch<React.SetStateAction<RelatedPromptContextT>>] = useState<RelatedPromptContextT>(EMPTY_RELATED_PROMPT_CONTEXT);
  const [projectName, setProjectName]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');
  const [projects, setProjects]: [string[], React.Dispatch<React.SetStateAction<string[]>>] = useState<string[]>([]);
  const [projectsReady, setProjectsReady]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = useState<boolean>(false);
  const [newProjectDialog, setNewProjectDialog]: [NewProjectDialogStatusT, React.Dispatch<React.SetStateAction<NewProjectDialogStatusT>>] = useState<NewProjectDialogStatusT>('closed');
  const [projectSettingsDialog, setProjectSettingsDialog]: [ProjectSettingsDialogStatusT, React.Dispatch<React.SetStateAction<ProjectSettingsDialogStatusT>>] = useState<ProjectSettingsDialogStatusT>('closed');
  const [bridgeSession, setBridgeSession]: [PersistedVscodeBridgeSessionT | undefined, React.Dispatch<React.SetStateAction<PersistedVscodeBridgeSessionT | undefined>>] = useState<PersistedVscodeBridgeSessionT | undefined>(loadPersistedVscodeBridgeSession);
  const [bridgeInput, setBridgeInput]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');
  const [bridgeConfigured, setBridgeConfigured]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = useState<boolean>(Boolean(bridgeSession));
  const [bridgeConnectionStatus, setBridgeConnectionStatus]: [BridgeConnectionStatusT, React.Dispatch<React.SetStateAction<BridgeConnectionStatusT>>] = useState<BridgeConnectionStatusT>('disconnected');
  const [bridgeRequestStatus, setBridgeRequestStatus]: [BridgeRequestStatusT, React.Dispatch<React.SetStateAction<BridgeRequestStatusT>>] = useState<BridgeRequestStatusT>('idle');
  const [bridgeWorkspaces, setBridgeWorkspaces]: [readonly VscodeWorkspaceFolderT[], React.Dispatch<React.SetStateAction<readonly VscodeWorkspaceFolderT[]>>] = useState<readonly VscodeWorkspaceFolderT[]>([]);
  const [selectedWorkspaceUris, setSelectedWorkspaceUris]: [readonly string[], React.Dispatch<React.SetStateAction<readonly string[]>>] = useState<readonly string[]>(loadVscodeWorkspaceSelection);
  const [selectedAgentUris, setSelectedAgentUris]: [readonly string[], React.Dispatch<React.SetStateAction<readonly string[]>>] = useState<readonly string[]>([]);
  const [workspaceTimestamp, setWorkspaceTimestamp]: [number, React.Dispatch<React.SetStateAction<number>>] = useState<number>(0);
  const [bridgeError, setBridgeError]: [string, React.Dispatch<React.SetStateAction<string>>] = useState<string>('');
  // UNTRUST-ALLOW-NULLISH: The bridge client is absent before connecting and after disconnect; identity checks guard all client cleanup and state updates.
  const bridgeClient: React.RefObject<VscodeBridgeConnectionT['client'] | null> = useRef<VscodeBridgeConnectionT['client'] | null>(null);
  // UNTRUST-ALLOW-NULLISH: The disconnect subscription starts absent before connection and is cleared when the bridge client closes or the app unmounts, so null is its deliberate initial state.
  const bridgeDisconnectSubscription: React.RefObject<(() => void) | null> = useRef<(() => void) | null>(null);
  // UNTRUST-ALLOW-NULLISH: A pending flow is absent until a test is selected or while it is being loaded; bridge connect handlers check before sending it.
  const pendingTestFlow: React.RefObject<TestCaseDetails | null> = useRef<TestCaseDetails | null>(null);
  const testFlowRequestSequence: React.RefObject<number> = useRef<number>(0);
  useEffect(function reconnectPersistedBridge(): void {
    if (!bridgeSession) return;
    void connectBridge(bridgeSession.endpoint, bridgeSession.sessionId);
  }, []);
  useEffect(function loadProjectInventory(): EffectCleanupT {
    const controller: AbortController = new AbortController();
    loadProjectNames(controller.signal).then(function applyProjectNames(names: string[]): void {
      if (controller.signal.aborted) return;
      const sortedNames: string[] = Array.from(new Set(names)).sort((left: string, right: string) => left.localeCompare(right));
      const savedProjectName: string | undefined = loadSavedProjectName();
      const initialProjectName: string = chooseInitialProjectName(savedProjectName, sortedNames);
      setProjects(sortedNames);
      setProjectName(initialProjectName);
      setProjectsReady(true);
    }).catch(function reportProjectNamesFailure(error: unknown): void {
      console.error('Project names request failed', error);
      if (!controller.signal.aborted) {
        setProjects([]);
        setProjectName('');
        setProjectsReady(true);
      }
    });
    return function cancelProjectInventoryRequest(): void { controller.abort(); };
  }, []);
  useEffect(function loadSelectedProjectClasses(): EffectCleanupT | void {
    if (!projectsReady || !projectName) return;
    const controller: AbortController = new AbortController();
    loadClassDetails(controller.signal, projectName).then(function initializeProjectModel(inventory: ClassInventoryT): void {
      const details: ClassDetails[] = inventory.classes;
      Model.current = new ClassWorkspaceModel();
      Model.current.initClasses(details);
      const graphDetails: ClassDetails[] = details.filter((item: ClassDetails) : unknown => item.state !== 'alias');
      if (graphDetails.length === 0) {
        // UNTRUST-ALLOW-NULLISH: An empty project inventory intentionally has no Diagram value, distinguishing its blank canvas from a graph projection while retaining the loaded-state object shape.
        setState({ status: 'ready', text: '', diagram: undefined });
        return;
      }
      // UNTRUST-ALLOW-NULLISH: The server can return an empty inventory, and Array.at returns undefined in that case; a non-empty inventory deliberately opens its first class without assuming a ClassDiagram declaration exists.
      const sourceClass: ClassDetails | undefined = graphDetails.at(0);
      const initial: Diagram | undefined = classDetailsToDiagramSet(graphDetails, inventory.memberChanges);
      if (!sourceClass || !initial) { setState({ status: 'error' }); return; }
      const text: string = Model.decompile(sourceClass);
      setState({ status: 'ready', text, diagram: initial });
    }).catch(function reportClassDetailsFailure(error: unknown): void { console.error('Class details request failed', error); if (!controller.signal.aborted) setState({ status: 'error' }); });
    return function cancelClassDetailsRequest(): void { controller.abort(); };
  }, [projectName, projectsReady]);
  useEffect(function closeBridgeOnAppUnmount(): EffectCleanupT {
    return function cleanupBridgeConnection(): void {
      if (bridgeDisconnectSubscription.current) bridgeDisconnectSubscription.current();
      // UNTRUST-ALLOW-NULLISH: Unmount cleanup clears the optional disconnect callback after invoking it, so later renders cannot treat the stale subscription as active.
      bridgeDisconnectSubscription.current = null;
      if (bridgeClient.current) void bridgeClient.current.close();
      // UNTRUST-ALLOW-NULLISH: Clearing the optional client reference after closing prevents an unmounted component or later cleanup pass from treating the old bridge connection as active.
      bridgeClient.current = null;
    };
  }, []);
  useEffect(function installBridgeWorkspaceTestHooks(): EffectCleanupT | void {
    if (!import.meta.env.DEV) return;
    const isConnectedHook = () : boolean => bridgeConnectionStatus === 'connected';
    const isConfiguredHook = () : boolean => bridgeConfigured;
    const lastFetchHook = () : number => workspaceTimestamp;
    const connectHook = async (connectionLink: string) : Promise<void> => connectBridge(connectionLink);
    const workspacesHook = () : readonly VscodeWorkspaceFolderT[] => bridgeWorkspaces;
    const setWorkspaceSelectionHook: (workspaceUris: readonly string[], aiSupportingUris: readonly string[]) => void = function setWorkspaceSelection(workspaceUris: readonly string[], aiSupportingUris: readonly string[]): void {
      const availableUris: Set<string> = new Set<string>();
      function collectUris(folders: readonly VscodeWorkspaceFolderT[]): void {
        for (const folder of folders) {
          availableUris.add(folder.uri);
          collectUris(folder.subfolders ?? []);
        }
      }
      collectUris(bridgeWorkspaces);
      setSelectedWorkspaceUris(workspaceUris.filter((uri: string) : unknown => availableUris.has(uri)));
      setSelectedAgentUris(aiSupportingUris.filter((uri: string) : unknown => availableUris.has(uri)));
    };
    if (window.__app) {
      window.__app.isVscodeBridgeConnected = isConnectedHook;
      window.__app.isVscodeBridgeConfigured = isConfiguredHook;
      window.__app.workspacesLastFetchTimestamp = lastFetchHook;
      window.__app.connectToVscodeBridge = connectHook;
      window.__app.getVscodeWorkspaces = workspacesHook;
      window.__app.setVscodeWorkspaceSelection = setWorkspaceSelectionHook;
    } else {
      window.__app = {
        isVscodeBridgeConnected: isConnectedHook,
        isVscodeBridgeConfigured: isConfiguredHook,
        workspacesLastFetchTimestamp: lastFetchHook,
        connectToVscodeBridge: connectHook,
        getVscodeWorkspaces: workspacesHook,
        setVscodeWorkspaceSelection: setWorkspaceSelectionHook,
      };
    }
    return function removeBridgeWorkspaceTestHooks(): void {
      if (!window.__app) return;
      delete window.__app.isVscodeBridgeConnected;
      delete window.__app.isVscodeBridgeConfigured;
      delete window.__app.workspacesLastFetchTimestamp;
      delete window.__app.connectToVscodeBridge;
      delete window.__app.getVscodeWorkspaces;
      delete window.__app.setVscodeWorkspaceSelection;
      if (Object.keys(window.__app).length === 0) delete window.__app;
    };
  });
  useEffect(function loadProjectTests(): EffectCleanupT | void {
    if (!projectsReady || !projectName) return;
    const controller: AbortController = new AbortController();
    loadTestsInventory(controller.signal, projectName).then(function applyProjectTests(tests: TestCaseDetails[]): void {
      if (!controller.signal.aborted) setTestsState({ status: 'ready', tests });
    }).catch(function reportProjectTestsFailure(error: unknown): void { console.error('Tests inventory request failed', error); if (!controller.signal.aborted) setTestsState({ status: 'error' }); });
    return function cancelProjectTestsRequest(): void { controller.abort(); };
  }, [projectName, projectsReady]);
  useEffect(function invalidateFlowWhenWorkspaceChanges(): void {
    if (testFlowState.status !== 'loading' && testFlowState.status !== 'ready' && testFlowState.status !== 'error') return;
    testFlowRequestSequence.current += 1;
    setTestFlowState({
      status: 'unavailable',
      identity: testFlowState.identity,
      reason: 'Workspace selection changed. Select the test again to load its flow.',
    });
  }, [selectedAgentUris, selectedWorkspaceUris]);
  useEffect(() => saveVscodeWorkspaceSelection(selectedWorkspaceUris), [selectedWorkspaceUris]);
  useEffect(function submitPendingTestFlowWhenBridgeConnects(): void {
    if (projectsReady && projectName) saveSelectedProjectName(projectName);
  }, [projectName, projectsReady]);
  function changeProject(nextProjectName: string): void {
    testFlowRequestSequence.current += 1;
    setTestFlowState({ status: 'idle' });
    setState({ status: 'loading' });
    setTestsState({ status: 'loading' });
    setProjectName(nextProjectName);
  }
  async function loadSelectedTestFlow(test: TestCaseDetails): Promise<void> {
    const identity: string = `${test.group}.${test.name}`;
    console.info('Selected test flow request path entered.', {
      identity,
      projectName,
      hasFlowFile: test.flowFile !== undefined,
      bridgeConnected: bridgeConnectionStatus === 'connected',
      selectedWorkspaceCount: selectedWorkspaceUris.length,
      selectedAiWorkspaceCount: selectedAgentUris.length,
    });
    const requestSequence: number = testFlowRequestSequence.current + 1;
    testFlowRequestSequence.current = requestSequence;
    if (!test.flowFile) {
      console.warn('No VS Code bridge request sent for selected test.', { identity, reason: 'missing-flow-file-metadata' });
      setTestFlowState({
        status: 'unavailable',
        identity,
        reason: 'No generated flow file is listed for this test.',
      });
      return;
    }
    // UNTRUST-ALLOW-NULLISH: Bridge requests are unavailable before connection and after disconnect; the guard below reports that state without calling a stale client.
    const client: VscodeBridgeConnectionT['client'] | null = bridgeClient.current;
    if (!client || bridgeConnectionStatus !== 'connected') {
      console.warn('No VS Code bridge request sent for selected test.', { identity, reason: 'bridge-not-connected' });
      pendingTestFlow.current = test;
      setTestFlowState({
        status: 'unavailable',
        identity,
        reason: 'Connect to the VS Code bridge and select the workspace containing this test flow.',
      });
      openProjectSettings();
      return;
    }
    setTestFlowState({ status: 'loading', identity });
    try {
      const options: ReturnType<typeof buildChatPromptOptions> = buildChatPromptOptions(bridgeWorkspaces, selectedWorkspaceUris, selectedAgentUris, projectName);
      console.info('Requesting generated test flow from VS Code bridge.', {
        identity,
        projectName,
        workspaceFolder: test.flowFile.workspaceFolder,
        filepath: test.flowFile.path,
        cwd: options.cwd,
        workFolders: options.workFolders,
      });
      const flow: TestFlow = await client.getTestFlow(projectName, [options.cwd, ...options.workFolders], test.flowFile.workspaceFolder, test.flowFile.path, test.group, test.name);
      if (testFlowRequestSequence.current === requestSequence) {
        console.info('Generated test flow received from VS Code bridge.', { identity, callCount: flow.calls.length });
        setTestFlowState({ status: 'ready', identity, flow });
      }
    } catch (error: unknown) {
      console.error('Generated test flow request failed.', { identity, error });
      if (testFlowRequestSequence.current === requestSequence) setTestFlowState({
        status: 'error',
        identity,
        reason: error instanceof Error ? error.message : 'Could not retrieve the generated test flow.',
      });
    }
  }
  useEffect(function resumePendingTestFlowAfterBridgeConnect(): void {
    if (bridgeConnectionStatus !== 'connected' || !pendingTestFlow.current) return;
    const test: TestCaseDetails = pendingTestFlow.current;
    // UNTRUST-ALLOW-NULLISH: Clearing the pending test after dispatch prevents later reconnect events from submitting the same selected test flow request twice.
    pendingTestFlow.current = null;
    void loadSelectedTestFlow(test);
  }, [bridgeConnectionStatus, bridgeWorkspaces]);
  function promptForProjectName(): void {
    setNewProjectDialog('open');
  }
  function openProjectSettings(): void {
    setBridgeInput('');
    setBridgeError('');
    setProjectSettingsDialog('open');
    if (bridgeSession && bridgeConnectionStatus !== 'connected' && bridgeRequestStatus !== 'connecting') {
      void connectBridge(bridgeSession.endpoint, bridgeSession.sessionId);
    }
  }
  async function connectBridge(connectionLink: string, sessionId?: string): Promise<void> {
    setBridgeRequestStatus('connecting');
    if (!bridgeConfigured) setBridgeConnectionStatus('disconnected');
    setBridgeError('');
    try {
      const connection: VscodeBridgeConnectionT = await connectToVscodeBridge(connectionLink.trim(), projectName, sessionId);
      if (bridgeDisconnectSubscription.current) bridgeDisconnectSubscription.current();
      // UNTRUST-ALLOW-NULLISH: Replace the prior optional subscription before attaching the new client's disconnect callback, preventing stale cleanup from being invoked later.
      bridgeDisconnectSubscription.current = null;
      if (bridgeClient.current) void bridgeClient.current.close();
      bridgeClient.current = connection.client;
      bridgeDisconnectSubscription.current = connection.client.onDisconnect(function handleBridgeDisconnect(): void {
        if (bridgeClient.current === connection.client) {
          // UNTRUST-ALLOW-NULLISH: The client reports disconnect, so clear its reference before updating state and prevent actions from using a stale connection.
          bridgeClient.current = null;
          if (bridgeDisconnectSubscription.current) bridgeDisconnectSubscription.current();
          // UNTRUST-ALLOW-NULLISH: The disconnect callback is one-shot for this client; clearing it prevents a later cleanup from treating the completed subscription as active.
          bridgeDisconnectSubscription.current = null;
          setBridgeConnectionStatus('disconnected');
        }
      });
      setBridgeInput(connectionLink.trim());
      setBridgeSession(connection.session);
      savePersistedVscodeBridgeSession(connection.session);
      setBridgeConfigured(true);
      setBridgeConnectionStatus('connected');
      setBridgeWorkspaces(connection.workspaces);
      const availableWorkspaceUrisList: readonly string[] = workspaceFolderUris(connection.workspaces);
      const availableWorkspaceUris: ReadonlySet<string> = new Set<string>(availableWorkspaceUrisList);
      setSelectedWorkspaceUris(function retainAvailableWorkspaceSelections(current: readonly string[]): readonly string[] {
        if (availableWorkspaceUrisList.length === 1 && availableWorkspaceUrisList[0]) return [availableWorkspaceUrisList[0]];
        const stillAvailable: string[] = current.filter((uri: string) : unknown => availableWorkspaceUris.has(uri));
        return stillAvailable;
      });
      if (availableWorkspaceUrisList.length === 1) setProjectSettingsDialog('closed');
      setSelectedAgentUris(function retainAvailableAgentWorkspaceSelections(current: readonly string[]): readonly string[] { return current.filter((uri: string) : unknown => availableWorkspaceUris.has(uri)); });
      setWorkspaceTimestamp(Date.now());
    } catch (error: unknown) {
      console.warn('VS Code bridge connection failed.', error);
      setBridgeError(bridgeConnectionFailureMessage(error));
      if (sessionId) {
        clearPersistedVscodeBridgeSession();
        // UNTRUST-ALLOW-NULLISH: A rejected reconnect invalidates the persisted session; clearing this state returns the settings dialog to manual bridge pairing with no stale endpoint.
        setBridgeSession(undefined);
        setBridgeConfigured(false);
      }
      setBridgeConnectionStatus('disconnected');
      if (sessionId || !bridgeConfigured) {
        setBridgeWorkspaces([]);
        setWorkspaceTimestamp(0);
      }
    } finally {
      setBridgeRequestStatus('idle');
    }
  }
  async function createNewProject(name: string): Promise<void> {
    await createProjectRequest(name);
    const projectNamesController: AbortController = new AbortController();
    const projectNames: string[] = await loadProjectNames(projectNamesController.signal);
    setProjects(Array.from(new Set(projectNames)).sort((left: string, right: string) => left.localeCompare(right)));
    setNewProjectDialog('closed');
    changeProject(name);
  }
  function toggleWorkspaceSelection(uri: string): void {
    const selected: boolean = selectedWorkspaceUris.includes(uri);
    setWorkspaceSubtreeSelected(uri, !selected);
  }
  function setWorkspaceSubtreeSelected(uri: string, selected: boolean): void {
    const workspace: VscodeWorkspaceFolderT | undefined = findWorkspaceFolder(bridgeWorkspaces, uri);
    if (!workspace) return;
    const subtreeUris: ReadonlySet<string> = new Set<string>(workspaceFolderUris([workspace]));
    setSelectedWorkspaceUris(function updateSelectedWorkspaceSubtree(current: readonly string[]): readonly string[] {
      if (selected) return [...new Set<string>([...current, ...subtreeUris])];
      const remaining: string[] = current.filter((selectedUri: string) : unknown => !subtreeUris.has(selectedUri));
      return remaining;
    });
    if (selected) setSelectedAgentUris((current: readonly string[]) => current.filter((selectedUri: string) : unknown => !subtreeUris.has(selectedUri)));
  }
  function cycleWorkspaceSelection(uri: string): void {
    const workspace: VscodeWorkspaceFolderT | undefined = findWorkspaceFolder(bridgeWorkspaces, uri);
    if (!workspace) return;
    const mode: WorkspaceSelectionModeT = workspaceSelectionMode(workspace, selectedWorkspaceUris, selectedAgentUris);
    if (mode === 'none') {
      if (workspace.configuredAgents.length > 0) {
        setSelectedAgentUris((current: readonly string[]) => current.includes(uri) ? current : [...current, uri]);
      } else {
        setWorkspaceSubtreeSelected(uri, true);
      }
      return;
    }
    if (mode === 'agent') {
      setWorkspaceSubtreeSelected(uri, true);
      return;
    }
    setWorkspaceSubtreeSelected(uri, false);
  }
  async function sendChatPrompt(prompt: string): Promise<string> {
    // UNTRUST-ALLOW-NULLISH: The bridge client is intentionally absent while disconnected; the following guard converts that transient UI state into a stable user-facing error.
    const client: VscodeBridgeConnectionT['client'] | null = bridgeClient.current;
    if (!client || bridgeConnectionStatus !== 'connected') logAndThrow(new Error('Connect to the VS Code bridge before sending a prompt.'));
    // UNTRUST-ALLOW-UNLOGGED-THROW: Rejections from the bridge are caught and logged by ChatPanel.sendPrompt, which presents the same failure to the user.
    const options: ReturnType<typeof buildChatPromptOptions> = buildChatPromptOptions(bridgeWorkspaces, selectedWorkspaceUris, selectedAgentUris, projectName);
    return client.promptAi(prompt, {
      cwd: options.cwd,
      workFolders: options.workFolders,
      projectName: options.projectName,
      relatedFile: askAboutContext.relatedFile,
      relatedClass: askAboutContext.relatedClass,
      relatedMember: askAboutContext.relatedMember,
    });
  }
  async function getActualCodeForClass(className: string, sourceFile: string): Promise<string> {
    // UNTRUST-ALLOW-NULLISH: Raw source retrieval is delegated to the existing VS Code Bridge API and is unavailable until the user has paired a live bridge client.
    const client: VscodeBridgeConnectionT['client'] | null = bridgeClient.current;
    if (!client || bridgeConnectionStatus !== 'connected') logAndThrow(new Error('Connect to the VS Code bridge to retrieve source code.'));
    const options: ReturnType<typeof buildChatPromptOptions> = buildChatPromptOptions(bridgeWorkspaces, selectedWorkspaceUris, selectedAgentUris, projectName);
    const roots: readonly string[] = [options.cwd, ...options.workFolders];
    const code: GetCodeResultT = await client.getCode(projectName, roots, sourceFile, className);
    return typeof code === 'string' ? code : code.join('\n\n');
  }
  function openAskAbout(className: string, memberName: string): void {
    setAskAboutContext({
      relatedFile: '',
      relatedClass: className,
      relatedMember: memberName });
    setAskAboutHeader(memberName ? <>Ask about <em>{memberName}</em> in <em>{className}</em></> : <>Ask about <em>{className}</em></>);
    setChatState('open');
  }
  function closeChatPanel(): void {
    setChatState('closed');
    setAskAboutHeader('');
    setAskAboutContext(EMPTY_RELATED_PROMPT_CONTEXT);
  }
  function toggleChatPanel(): void {
    if (chatState === 'open') {
      closeChatPanel();
      return;
    }
    setChatState('open');
  }
  function renderModeContent(): React.ReactNode {
    if (mode === 'classes') {
      if (state.status === 'loading') return <section className="mode-message" role="status">Loading class details...</section>;
      if (state.status === 'error') return <section className="mode-message" role="alert">Could not load class details. Check that the server is running and reload.</section>;
      return <Workspace key={projectName} initialText={state.text} initial={state.diagram} bridgeConnectionStatus={bridgeConnectionStatus} onConnect={openProjectSettings} onAskAbout={openAskAbout} onGetActualCode={getActualCodeForClass} />;
    }
    if (mode === 'tests') {
      if (testsState.status === 'loading') return <section className="mode-message" role="status">Loading tests inventory...</section>;
      if (testsState.status === 'error') return <section className="mode-message" role="alert">Could not load tests inventory. Check that the server is running and reload.</section>;
      return <TestsWorkspace key={projectName} tests={testsState.tests} flowState={testFlowState} onSelectTest={(test: TestCaseDetails): void => { void loadSelectedTestFlow(test); }} onConnect={openProjectSettings} />;
    }
    return <SemanticsWorkspace />;
  }
  return <main>
    <Topbar
      mode={mode}
      onModeChange={setMode}
      showProjectSettings={bridgeConnectionStatus !== 'connected' || workspaceFolderUris(bridgeWorkspaces).length !== 1 ? 'open' : 'closed'}
      chatState={chatState}
      onChatToggle={toggleChatPanel}
      projectName={projectName}
      projects={projects}
      onProjectChange={changeProject}
      onNewProject={promptForProjectName}
      onProjectSettings={openProjectSettings}
    />
    {renderModeContent()}
    {chatState === 'open' ? <ChatPanel onClose={closeChatPanel} bridgeConnectionStatus={bridgeConnectionStatus} onConnect={openProjectSettings} onSend={sendChatPrompt} askAboutHeader={askAboutHeader} /> : ""}
    {newProjectDialog === 'open' ? <NewProjectDialog onCancel={() => setNewProjectDialog('closed')} onCreate={createNewProject} /> : ''}
    {projectSettingsDialog === 'open' ? <VscodeBridgeSettingsDialog
      connectionStatus={bridgeConnectionStatus}
      requestStatus={bridgeRequestStatus}
      connectionUrl={bridgeInput}
      workspaces={bridgeWorkspaces}
      selectedWorkspaceUris={selectedWorkspaceUris}
      selectedAgentUris={selectedAgentUris}
      errorMessage={bridgeError}
      onCancel={() => setProjectSettingsDialog('closed')}
      onConnectionUrlChange={setBridgeInput}
      onWorkspaceToggle={toggleWorkspaceSelection}
      onWorkspaceCycle={cycleWorkspaceSelection}
      onConnect={() => { void connectBridge(bridgeInput); }}
    /> : ''}
  </main>;
}

// UNTRUST-ALLOW-NULLISH: The browser DOM API returns null when the mount element is absent; the following guard prevents passing an absent element to React and does not expose that value outside this boundary.
const ROOT: HTMLElement | null = document.getElementById('root');
if (ROOT) createRoot(ROOT).render(<App />);
