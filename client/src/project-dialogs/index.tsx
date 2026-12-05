import { useEffect, useState, type ReactElement } from 'react';
import type { ArchitecturalModule } from '../architecture/index';
import type { BridgeConnectionStatusT, BridgeRequestStatusT, EffectCleanupT } from '../ui-state/index';
import { workspaceFolderDisplayName, workspaceFolderDisplayPath, type VscodeWorkspaceFolderT } from '../vscode-bridge/index';
import { workspaceSelectionMode, workspaceFolderUris, workspaceSelectionIcon, toggleSetEntry, type WorkspaceSelectionModeT } from '../workspace-folders/index';

export declare abstract class ProjectDialogsModule extends ArchitecturalModule {}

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

export function NewProjectDialog({ onCancel, onCreate }: NewProjectDialogProps) {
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

export function VscodeBridgeSettingsDialog({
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
