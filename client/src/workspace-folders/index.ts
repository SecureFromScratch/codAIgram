import type { ArchitecturalModule } from '../architecture/index';
import type { WorkspaceFolderT } from '../vscode-bridge/index';

export declare abstract class WorkspaceFoldersModule extends ArchitecturalModule {}

export type WorkspaceSelectionModeT = 'none' | 'agent' | 'folder';

export function foldersScannedForProject(workspaces: readonly WorkspaceFolderT[], scannedFolderPaths: readonly string[]): readonly WorkspaceFolderT[] {
  const scannedPaths: ReadonlySet<string> = new Set<string>(scannedFolderPaths.map(normalizeFolderPath));
  return workspaces.flatMap((workspace: WorkspaceFolderT): readonly WorkspaceFolderT[] => folderPathsForWorkspace(workspace, scannedFolderPaths, scannedPaths));
}

function folderPathsForWorkspace(workspace: WorkspaceFolderT, scannedFolderPaths: readonly string[], scannedPaths: ReadonlySet<string>): readonly WorkspaceFolderT[] {
  const scannedSubfolders: readonly WorkspaceFolderT[] = foldersScannedForProject(workspace.subfolders ?? [], scannedFolderPaths);
  if (!folderPathMatches(workspace.uri, scannedPaths)) return scannedSubfolders;
  const scannedWorkspace: WorkspaceFolderT = {
    name: workspace.name,
    uri: workspace.uri,
    index: workspace.index,
    configuredAgents: workspace.configuredAgents,
    ...(scannedSubfolders.length === 0 ? {} : { subfolders: scannedSubfolders }),
  };
  return [scannedWorkspace];
}

function folderPathMatches(folderUri: string, scannedPaths: ReadonlySet<string>): boolean {
  const normalizedUriPath: string = normalizeFolderPath(folderUri);
  if (scannedPaths.has(normalizedUriPath)) return true;
  for (const scannedPath of scannedPaths) {
    const isRelativePath: boolean = !scannedPath.startsWith('/') && !/^[a-z]:\//u.test(scannedPath);
    if (isRelativePath && normalizedUriPath.endsWith(`/${scannedPath}`)) return true;
  }
  return false;
}

function normalizeFolderPath(value: string): string {
  let path: string = value;
  if (value.startsWith('file:')) {
    const url: URL = new URL(value);
    path = decodeURIComponent(url.pathname);
    if (url.hostname) path = `//${url.hostname}${path}`;
  } else {
    path = value;
  }
  return path.replace(/\\/gu, '/').replace(/^\/([a-zA-Z]:\/)/u, '$1').replace(/\/+$/u, '').toLocaleLowerCase();
}

export function workspaceSelectionMode(workspace: WorkspaceFolderT, selectedWorkspaceUris: readonly string[], selectedAgentUris: readonly string[]): WorkspaceSelectionModeT {
  if (selectedWorkspaceUris.includes(workspace.uri)) return 'folder';
  if (selectedAgentUris.includes(workspace.uri)) return 'agent';
  return 'none';
}

export function findWorkspaceFolder(workspaces: readonly WorkspaceFolderT[], uri: string): WorkspaceFolderT | undefined {
  for (const workspace of workspaces) {
    if (workspace.uri === uri) return workspace;
    const nested: WorkspaceFolderT | undefined = findWorkspaceFolder(workspace.subfolders ?? [], uri);
    if (nested) return nested;
  }
  // UNTRUST-ALLOW-NULLISH: A missing workspace URI means there is no selected folder to update; callers use this absence to leave the selection unchanged.
  return undefined;
}

export function workspaceFolderUris(workspaces: readonly WorkspaceFolderT[]): readonly string[] {
  return workspaces.flatMap((workspace: WorkspaceFolderT) : string | readonly string[] => [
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
