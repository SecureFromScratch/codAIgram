import type { WorkspaceFolderInfo } from '@codaigram/bridge-protocol';

export interface MockWorkspaceFolderTree extends WorkspaceFolderInfo {
  readonly subfolders?: readonly MockWorkspaceFolderTree[];
}

export function workspaceFoldersForScannedPaths(folders: readonly MockWorkspaceFolderTree[], scannedFolderPaths: readonly string[]): readonly MockWorkspaceFolderTree[] {
  const scannedPaths: ReadonlySet<string> = new Set<string>(scannedFolderPaths.map(normalizeFolderPath));
  return foldersForScannedPaths(folders, scannedFolderPaths, scannedPaths);
}

function foldersForScannedPaths(folders: readonly MockWorkspaceFolderTree[], scannedFolderPaths: readonly string[], scannedPaths: ReadonlySet<string>): readonly MockWorkspaceFolderTree[] {
  const selectedFolders: MockWorkspaceFolderTree[] = [];
  for (const folder of folders) {
    const matchingSubfolders: readonly MockWorkspaceFolderTree[] = foldersForScannedPaths(folder.subfolders ?? [], scannedFolderPaths, scannedPaths);
    if (!folderPathMatches(folder.uri, scannedPaths)) {
      selectedFolders.push(...matchingSubfolders);
    } else if (matchingSubfolders.length > 0) {
      selectedFolders.push({
        name: folder.name,
        uri: folder.uri,
        index: folder.index,
        configuredAgents: folder.configuredAgents,
        subfolders: matchingSubfolders,
      });
    } else {
      selectedFolders.push({
        name: folder.name,
        uri: folder.uri,
        index: folder.index,
        configuredAgents: folder.configuredAgents,
      });
    }
  }
  return selectedFolders;
}

function folderPathMatches(folderUri: string, scannedPaths: ReadonlySet<string>): boolean {
  const normalizedUriPath: string = normalizeFolderPath(folderUri);
  if (scannedPaths.has(normalizedUriPath)) return true;
  for (const scannedPath of scannedPaths) {
    const isRelativeScanPath: boolean = !scannedPath.startsWith('/') && !/^[a-z]:\//u.test(scannedPath);
    if (isRelativeScanPath && normalizedUriPath.endsWith(`/${scannedPath}`)) return true;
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
  const normalizedPath: string = path.replace(/\\/gu, '/').replace(/^\/([a-zA-Z]:\/)/u, '$1').replace(/\/+$/u, '').toLocaleLowerCase();
  return normalizedPath;
}
