import { useCallback, useEffect, useRef, useState } from 'react';
import type { Result } from 'neverthrow';
import type { ArchitecturalModule } from '../architecture/index';
import type { BridgeConnectionStatusT, EffectCleanupT } from '../ui-state/index';
import { parseDiagram, type Diagram, type ParseResultT } from '../model/index';
import { classDetailsToDiagram, classDetailsToDiagramSet, type ClassDetailsT } from '../class-projection/index';
import { Model } from '../model-current/index';
import { readAppStorageValue, writeAppStorageValue, type AppStorageKeyT, type AppStorageReadT } from '../app-storage/index';
import { logAndThrow } from '../client_utils/index';
import { Editor } from '../editor/index';
import { Canvas } from '../canvas/index';

export declare abstract class ClassesWorkspaceModule extends ArchitecturalModule {}

interface DocumentState {
  shown: string[];
  validity: 'valid' | 'invalid';
}

interface WorkspaceProps {
  initialText: string;
  initial: Diagram | undefined;
  // TEMPORARY COMPONENT FILTER FEATURE: Suppress graph placeholder nodes for classes outside the selected component.
  // UNTRUST-ALLOW-BOOLEAN: This feature's state is whether a component filter is active; passing this binary rendering mode unchanged keeps graph projection and workspace UI behavior synchronized.
  componentFilterActive: boolean;
  bridgeConnectionStatus: BridgeConnectionStatusT;
  onConnect: () => void;
  onAskAbout: (className: string, memberName: string) => void;
  onGetActualCode: (className: string, sourceFile: string) => Promise<string>; }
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
    const classModel: Result<ClassDetailsT, Error> = Model.current.tryGetModel(className);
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
    const classModel: Result<ClassDetailsT, Error> = Model.current.tryGetModel(className);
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
  const details: ClassDetailsT[] = [];
  for (const className of orderedNames) {
    const classModel: Result<ClassDetailsT, Error> = Model.current.tryGetModel(className);
    if (!classModel.isOk() || classModel.value.state === 'deleted') continue;
    if (classModel.value.state === 'alias') continue;
    if (!preferred.has(className) && classModel.value.state === 'partial' && !referencesPartialClass(className, referenceText)) continue;
    details.push(classModel.value);
  }
  return classDetailsToDiagramSet(details);
}

export function Workspace({ initialText, initial, componentFilterActive, bridgeConnectionStatus, onConnect, onAskAbout, onGetActualCode }: WorkspaceProps) {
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
      const classModel: Result<ClassDetailsT, Error> = Model.current.tryGetModel(name);
      if (classModel.isOk() && classModel.value.state !== 'deleted' && !(classModel.value.state === 'partial' && referencesPartialClass(name, text))) hidden.push(name);
    }
    return hidden;
  }, []);
  const goToClass: (className: string) => void = useCallback(function focusClassFromEditor(className: string): void {
    setGraphFocus((previous: { className: string; revision: number }) => ({ className, revision: previous.revision + 1 }));
  }, []);
  function classText(className: string): string {
    const classModel: Result<ClassDetailsT, Error> = Model.current.tryGetModel(className);
    return classModel.isOk() ? Model.decompile(classModel.value) : className;
  }
  const change: (value: string) => void = useCallback(function update(value: string): void {
    const command: RegExpMatchArray | string[] = value.match(/^([A-Za-z_][A-Za-z0-9_]*)@[ \t]*$/m) ?? [];
    const requested: string = command.at(1) ?? '';
    if (requested && !document.current.shown.includes(requested)) {
      const requestedClass: Result<ClassDetailsT, Error> = Model.current.tryGetModel(requested);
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
      const existing: Result<ClassDetailsT, Error> = Model.current.tryGetModel(name);
      if (existing.isOk() && !(existing.value.state === 'partial' && referencesPartialClass(name, value))) nameConflicts = true;
    }
    if (nameConflicts) { document.current.validity = 'invalid'; setMessage('A hidden class already has that name. Showing the last valid diagram.'); return; }
    const modelUpdates: ClassDetailsT[] = [];
    for (const block of blocks) {
      const parsed: ClassDetailsT | Error = Model.parse(block);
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
    const ordered: readonly ClassDetailsT[] = Model.current.getClassChain(rootName);
    if (ordered.length === 0) return;
    const orderedNames: string[] = ordered.map((details: ClassDetailsT) : string => details.name.exposeUnchecked());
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
    const tryGetModelHook = (name: string) : Result<ClassDetailsT, Error> => Model.current.tryGetModel(name);
    const getClassChainHook = (name: string) : readonly ClassDetailsT[] => Model.current.getClassChain(name);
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
          onGoToClass={goToClass}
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
          // TEMPORARY COMPONENT FILTER FEATURE: Prevent references to classes outside the selected component from becoming graph nodes.
          componentFilterActive={componentFilterActive}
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
