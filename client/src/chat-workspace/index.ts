import type { ArchitecturalModule } from '../architecture/index';
import type { PromptOptions, WorkspaceFolderT } from '../bridge-protocol/index';
import { logAndThrow } from '../client_utils/index';

export function buildChatPromptOptions(
  workspaces: readonly WorkspaceFolderT[],
  selectedWorkspaceUris: readonly string[],
  selectedAgentUris: readonly string[],
  projectName: string,
): Required<PromptOptions> {
  const allWorkspaces: readonly WorkspaceFolderT[] = flattenWorkspaceFolders(workspaces);
  const selectedWorkspaces: readonly WorkspaceFolderT[] = allWorkspaces.filter((workspace: WorkspaceFolderT) : boolean =>
    selectedWorkspaceUris.includes(workspace.uri) || selectedAgentUris.includes(workspace.uri),
  );
  const activeWorkspaces: readonly WorkspaceFolderT[] = selectedWorkspaces.length > 0 ? selectedWorkspaces : allWorkspaces;
  const selectedAiSupportingWorkspaces: readonly WorkspaceFolderT[] = activeWorkspaces.filter((workspace: WorkspaceFolderT) : boolean =>
    selectedAgentUris.includes(workspace.uri) && workspace.configuredAgents.includes('codex'),
  );
  const cwdWorkspace: WorkspaceFolderT | undefined = selectedAiSupportingWorkspaces.at(0) ?? activeWorkspaces.at(0);
  if (!cwdWorkspace) return logAndThrow(new Error('No VS Code workspace folder is available for chat.'));

  const cwd: string = workspaceUriToPath(cwdWorkspace.uri);
  const workFolders: readonly string[] = activeWorkspaces
    .map((workspace: WorkspaceFolderT) : string => workspaceUriToPath(workspace.uri))
    .filter((folderPath: string) : boolean => folderPath !== cwd);
  return {
    cwd,
    workFolders,
    projectName,
    relatedFile: '',
    relatedClass: '',
    relatedMember: '',
  };
}

function flattenWorkspaceFolders(workspaces: readonly WorkspaceFolderT[]): readonly WorkspaceFolderT[] {
  return workspaces.flatMap((workspace: WorkspaceFolderT) : WorkspaceFolderT | readonly WorkspaceFolderT[] => [
    workspace,
    ...flattenWorkspaceFolders(workspace.subfolders ?? []),
  ]);
}

function workspaceUriToPath(uri: string): string {
  const parsed: URL = new URL(uri);
  if (parsed.protocol !== 'file:') {
    return logAndThrow(new Error('VS Code workspace folders must use file URIs.'));
  }
  let path: string = decodeURIComponent(parsed.pathname);
  if (/^\/[a-zA-Z]:/.test(path)) path = path.slice(1);
  if (parsed.hostname.length > 0) path = `//${parsed.hostname}${path}`;
  return path.replace(/\\/g, '/').replace(/\/$/, '') || '/';
}

export declare abstract class ChatWorkspaceModule extends ArchitecturalModule {}
