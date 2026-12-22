import { err, ok, Result } from "neverthrow";
import { validateChatPromptRequest, validateRequest } from "./pingValidation.js";
import type { ValidatedRequest } from "./pingValidation.js";
import { isSafeTestFlowPath } from "./testFlow.js";
export interface WorkspaceFolderInfo {
  readonly name: string;
  readonly uri: string;
  readonly index: number;
  readonly configuredAgents: readonly string[];
  readonly subfolders?: readonly WorkspaceFolderInfo[];
}
export interface WorkspaceSyncRequest extends ValidatedRequest {
  readonly syncTimestamp?: number;
  readonly cwd?: string;
  readonly workFolders?: readonly string[];
  readonly projectName?: string;
  readonly scannedFolderPaths?: readonly string[];
  readonly relatedFile?: string;
  readonly relatedClass?: string;
  readonly relatedMember?: string;
  readonly scanType?: "tests" | "classes";
  readonly filepath?: string;
  readonly typeName?: string;
  readonly workspaceFolder?: string;
  readonly group?: string;
  readonly testName?: string;
}
export interface ScanRequest extends WorkspaceSyncRequest {
  readonly projectName: string;
  readonly scanType: "tests" | "classes";
  readonly workFolders: readonly string[];
}
export interface GetCodeRequest extends WorkspaceSyncRequest {
  readonly type: "code/get";
  readonly projectName: string;
  readonly workFolders: readonly string[];
  readonly filepath: string;
  readonly typeName: string;
}
export interface GetTestFlowRequest extends WorkspaceSyncRequest {
  readonly type: "test-flow/get";
  readonly projectName: string;
  readonly workFolders: readonly string[];
  readonly filepath: string;
  readonly workspaceFolder: string;
  readonly group: string;
  readonly testName: string;
}
export interface ChatPromptRequest extends WorkspaceSyncRequest {
  readonly type: "chat" | "chat/ask";
  readonly prompt: string;
  readonly cwd: string;
  readonly workFolders: readonly string[];
  readonly projectName: string;
  readonly relatedFile: string;
  readonly relatedClass: string;
  readonly relatedMember: string;
}
export function isChatPromptRequest(request: WorkspaceSyncRequest): request is ChatPromptRequest {
  return (request.type === "chat" || request.type === "chat/ask") &&
    typeof request.prompt === "string" &&
    typeof request.cwd === "string" &&
    Array.isArray(request.workFolders) &&
    request.workFolders.every((folder: string): boolean => typeof folder === "string") &&
    typeof request.projectName === "string" &&
    typeof request.relatedFile === "string" &&
    typeof request.relatedClass === "string" &&
    typeof request.relatedMember === "string";
}
interface RawSyncRequest {
  readonly version: unknown;
  readonly type: unknown;
  readonly id: unknown;
  readonly targetId?: unknown;
  readonly syncTimestamp?: unknown;
  readonly prompt?: unknown;
  readonly cwd?: unknown;
  readonly workFolders?: unknown;
  readonly projectName?: unknown;
  readonly scannedFolderPaths?: unknown;
  readonly relatedFile?: unknown;
  readonly relatedClass?: unknown;
  readonly relatedMember?: unknown;
  readonly scanType?: unknown;
  readonly filepath?: unknown;
  readonly typeName?: unknown;
  readonly workspaceFolder?: unknown;
  readonly group?: unknown;
  readonly testName?: unknown;
}

interface WorkspaceSyncRequestBuilder {
  type: string;
  id: string;
  targetId?: string;
  syncTimestamp?: number;
  prompt?: string;
  cwd?: string;
  workFolders?: readonly string[];
  projectName?: string;
  scannedFolderPaths?: readonly string[];
  relatedFile?: string;
  relatedClass?: string;
  relatedMember?: string;
  scanType?: "tests" | "classes";
  filepath?: string;
  typeName?: string;
  workspaceFolder?: string;
  group?: string;
  testName?: string;
}

function isValidSyncTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
export class WorkspaceSyncState {
  private timestamp: number = Date.now();
  public currentTimestamp(): number {
    return this.timestamp;
  }
  public changed(): number {
    const now: number = Date.now();
    this.timestamp = now > this.timestamp ? now : this.timestamp + 1;
    return this.timestamp;
  }
}
export async function validateWorkspaceRequest(text: string): Promise<Result<WorkspaceSyncRequest, string>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  }
  catch (error: unknown) {
    console.warn("Workspace request JSON parsing failed.", error);
    return err("Invalid JSON");
  }
  if (!(typeof parsed === "object" && parsed !== null))
    return err("Invalid request");
  const raw: RawSyncRequest = parsed as RawSyncRequest;
  const keys: readonly string[] = Object.keys(parsed);
  const isChat: boolean = raw.type === "chat" || raw.type === "chat/ask";
  const isScan: boolean = raw.type === "scan/tests" || raw.type === "scan/classes";
  const isCodeGet: boolean = raw.type === "code/get";
  const isTestFlowGet: boolean = raw.type === "test-flow/get";
  let allowed: readonly string[] = ["version", "type", "id", "syncTimestamp"];
  if (raw.type === "cancel") allowed = ["version", "type", "id", "targetId", "syncTimestamp"];
  else if (isChat) allowed = ["version", "type", "id", "syncTimestamp", "prompt", "cwd", "workFolders", "projectName", "relatedFile", "relatedClass", "relatedMember"];
  else if (isScan) allowed = ["version", "type", "id", "projectName", "workFolders"];
  else if (raw.type === "workspace_folders") allowed = ["version", "type", "id", "projectName", "scannedFolderPaths"];
  else if (isCodeGet) allowed = ["version", "type", "id", "projectName", "workFolders", "filepath", "typeName"];
  else if (isTestFlowGet) allowed = ["version", "type", "id", "projectName", "workFolders", "workspaceFolder", "filepath", "group", "testName"];
  if ((raw.type === "workspace_folders" || isScan) && (typeof raw.projectName !== "string" || raw.projectName.length === 0))
    return err("Invalid project name");
  if (raw.type === "workspace_folders" && (!Array.isArray(raw.scannedFolderPaths) || raw.scannedFolderPaths.some((folderPath: unknown): boolean => typeof folderPath !== "string" || folderPath.length === 0))) return err("Invalid scanned folder paths");
  if (keys.some((key: string): boolean => !allowed.includes(key)))
    return err("Invalid request");
  if (isChat && (typeof raw.prompt !== "string" || raw.prompt.length === 0 || raw.prompt.length > 65536))
    return err("Invalid prompt");
  if (!isChat && "prompt" in raw && (typeof raw.prompt !== "string" || raw.prompt.length === 0 || raw.prompt.length > 65536))
    return err("Invalid prompt");
  if (isChat && (typeof raw.cwd !== "string" || raw.cwd.length === 0))
    return err("Invalid cwd");
  if ("cwd" in raw && (typeof raw.cwd !== "string" || raw.cwd.length === 0))
    return err("Invalid cwd");
  if (isChat && !Array.isArray(raw.workFolders))
    return err("Invalid work folders");
  if ("workFolders" in raw && (!Array.isArray(raw.workFolders) || raw.workFolders.some((folder: unknown): boolean => typeof folder !== "string" || folder.length === 0)))
    return err("Invalid work folders");
  if (isChat && (typeof raw.projectName !== "string" || raw.projectName.length === 0))
    return err("Invalid project name");
  if (isChat && (typeof raw.relatedFile !== "string" || typeof raw.relatedClass !== "string" || typeof raw.relatedMember !== "string"))
    return err("Invalid related context");
  if (isScan && (!Array.isArray(raw.workFolders) || raw.workFolders.length === 0))
    return err("Invalid work folders");
  if (isCodeGet && (typeof raw.projectName !== "string" || raw.projectName.length === 0 || !Array.isArray(raw.workFolders) || raw.workFolders.length === 0 || raw.workFolders.some((folder: unknown): boolean => typeof folder !== "string" || folder.length === 0) || typeof raw.filepath !== "string" || raw.filepath.length === 0 || typeof raw.typeName !== "string" || raw.typeName.length === 0))
    return err("Invalid code request");
  if (isTestFlowGet && (typeof raw.projectName !== "string" || raw.projectName.length === 0 || !Array.isArray(raw.workFolders) || raw.workFolders.length === 0 || raw.workFolders.some((folder: unknown): boolean => typeof folder !== "string" || folder.length === 0) || typeof raw.workspaceFolder !== "string" || raw.workspaceFolder.length === 0 || !isSafeTestFlowPath(raw.filepath) || typeof raw.group !== "string" || raw.group.length === 0 || typeof raw.testName !== "string" || raw.testName.length === 0))
    return err("Invalid test flow request");
  if ("syncTimestamp" in raw && !isValidSyncTimestamp(raw.syncTimestamp))
    return err("Invalid sync timestamp");
  if (isChat) {
    const chatValidation: Result<void, string> = await validateChatPromptRequest(raw);
    if (chatValidation.isErr())
      return err(chatValidation.error);
  }
  const baseText: string = raw.type === "cancel"
    ? JSON.stringify({
      version: raw.version,
      type: raw.type,
      id: raw.id,
      targetId: raw.targetId
    })
    : JSON.stringify({ version: raw.version, type: raw.type, id: raw.id});
  const validated: Result<ValidatedRequest, string> = await validateRequest(baseText);
  if (validated.isErr())
    return err(validated.error);
  const context: WorkspaceSyncRequestBuilder = { type: validated.value.type, id: validated.value.id };
  if (typeof raw.prompt === "string") context.prompt = raw.prompt;
  if (typeof raw.cwd === "string") context.cwd = raw.cwd;
  if (Array.isArray(raw.workFolders)) context.workFolders = raw.workFolders as readonly string[];
  if (typeof raw.projectName === "string") context.projectName = raw.projectName;
  if (Array.isArray(raw.scannedFolderPaths)) context.scannedFolderPaths = raw.scannedFolderPaths as readonly string[];
  if (typeof raw.relatedFile === "string") context.relatedFile = raw.relatedFile;
  if (typeof raw.relatedClass === "string") context.relatedClass = raw.relatedClass;
  if (typeof raw.relatedMember === "string") context.relatedMember = raw.relatedMember;
  if (raw.type === "scan/tests") context.scanType = "tests";
  if (raw.type === "scan/classes") context.scanType = "classes";
  if (isCodeGet) {
    context.projectName = raw.projectName as string;
    context.workFolders = raw.workFolders as readonly string[];
    context.filepath = raw.filepath as string;
    context.typeName = raw.typeName as string;
  }
  if (isTestFlowGet) {
    context.projectName = raw.projectName as string;
    context.workFolders = raw.workFolders as readonly string[];
    context.filepath = raw.filepath as string;
    context.workspaceFolder = raw.workspaceFolder as string;
    context.group = raw.group as string;
    context.testName = raw.testName as string;
  }
  if (isValidSyncTimestamp(raw.syncTimestamp)) context.syncTimestamp = raw.syncTimestamp;
  if ("targetId" in validated.value) context.targetId = validated.value.targetId;
  return ok(context);
}
