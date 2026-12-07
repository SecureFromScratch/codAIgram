import type { ArchitecturalModule } from '../architecture/index';
import type { VscodeWorkspaceFolderT } from '../vscode-bridge/index';

export declare abstract class WorkspaceFoldersModule extends ArchitecturalModule {}

export type WorkspaceSelectionModeT = 'none' | 'agent' | 'folder';

export function foldersScannedForProject(workspaces: readonly VscodeWorkspaceFolderT[], componentNames: readonly string[]): readonly VscodeWorkspaceFolderT[] {
  const scannedComponents: ReadonlySet<string> = new Set<string>(componentNames);
  return workspaces.flatMap((workspace: VscodeWorkspaceFolderT): readonly VscodeWorkspaceFolderT[] => {
    const scannedSubfolders: readonly VscodeWorkspaceFolderT[] = foldersScannedForProject(workspace.subfolders ?? [], componentNames);
    if (!scannedComponents.has(workspace.name)) return scannedSubfolders;
    return [{ ...workspace, ...(scannedSubfolders.length > 0 ? { subfolders: scannedSubfolders } : {}) }];
  });
}

export function workspaceSelectionMode(workspace: VscodeWorkspaceFolderT, selectedWorkspaceUris: readonly string[], selectedAgentUris: readonly string[]): WorkspaceSelectionModeT {
  if (selectedWorkspaceUris.includes(workspace.uri)) return 'folder';
  if (selectedAgentUris.includes(workspace.uri)) return 'agent';
  return 'none';
}

export function findWorkspaceFolder(workspaces: readonly VscodeWorkspaceFolderT[], uri: string): VscodeWorkspaceFolderT | undefined {
  for (const workspace of workspaces) {
    if (workspace.uri === uri) return workspace;
    const nested: VscodeWorkspaceFolderT | undefined = findWorkspaceFolder(workspace.subfolders ?? [], uri);
    if (nested) return nested;
  }
  // UNTRUST-ALLOW-NULLISH: A missing workspace URI means there is no selected folder to update; callers use this absence to leave the selection unchanged.
  return undefined;
}

export function workspaceFolderUris(workspaces: readonly VscodeWorkspaceFolderT[]): readonly string[] {
  return workspaces.flatMap((workspace: VscodeWorkspaceFolderT) : string | readonly string[] => [
    workspace.uri,
    ...workspaceFolderUris(workspace.subfolders ?? []),
  ]);
}

export function workspaceSelectionIcon(mode: WorkspaceSelectionModeT): string {
  if (mode === 'agent') return '🤖';
  if (mode === 'folder') return '📁';
  return '☐';
}

export function toggleSetEntry(current: ReadonlySet<string>, value: string): ReadonlySet<string> {
  const updated: Set<string> = new Set<string>(current);
  if (updated.has(value)) updated.delete(value);
  else updated.add(value);
  return updated;
}
