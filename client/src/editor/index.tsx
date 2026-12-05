import { useEffect, useRef, useState } from 'react';
import { EditorState, Transaction } from '@codemirror/state';
import { history, historyKeymap } from '@codemirror/commands';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import type { ArchitecturalModule } from '../architecture/index';
import type { ClassContextMenuT, EffectCleanupT } from '../ui-state/index';
import { dslErrorsFor, dslErrorTooltip, dslHighlighting } from '../dsl-highlighting/index';

export declare abstract class EditorModule extends ArchitecturalModule {}

// UNTRUST-ALLOW-NULLISH: React initializes DOM refs with null before mounting and resets them when unmounted, so component helpers must accept that framework-managed lifecycle state.
type EditorHostRefT = React.RefObject<HTMLDivElement | null>;

// UNTRUST-ALLOW-NULLISH: React initializes editor refs with null before mounting and clears them during teardown, so helper functions must model the framework-managed lifecycle state.
type EditorViewRefT = React.RefObject<EditorView | null>;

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

export function Editor({ initialText, onChange, onGoToClass, onAskAbout, selection, hiddenNames }: EditorProps) {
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
