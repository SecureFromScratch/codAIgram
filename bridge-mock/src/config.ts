import * as fs from "node:fs";
import { isSafeTestFlowPath, isTestFlow } from "@codaigram/bridge-protocol";
import type { TestFlow, WorkspaceFolderInfo } from "@codaigram/bridge-protocol";

export function logAndThrow(message: string): never {
  const error: Error = new Error(message);
  console.error(error);
  // UNTRUST-ALLOW-UNLOGGED-THROW: The complete error object was written to stderr above; rethrowing this same error preserves the original validation message and stack for the caller.
  throw error;
}

export interface PromptResponsePair {
  readonly prompt: string;
  readonly response: string;
  readonly expectedCwd: string;
  readonly expectedWorkFolders: readonly string[];
}

export interface CodeResponsePair {
  readonly projectName: string;
  readonly expectedWorkFolders: readonly string[];
  readonly filepath: string;
  readonly typeName: string;
  readonly code: string | readonly string[];
}

export interface TestFlowResponsePair {
  readonly projectName: string;
  readonly expectedWorkFolders: readonly string[];
  readonly workspaceFolder: string;
  readonly filepath: string;
  readonly group: string;
  readonly testName: string;
  readonly flow: TestFlow;
  readonly delayMs?: number;
}

type MockWorkspaceFolderInfoT = WorkspaceFolderInfo & {
  readonly subfolders?: readonly MockWorkspaceFolderInfoT[];
};

export interface MockConfig {
  readonly port?: number;
  readonly authtoken: string;
  readonly workspaceFolders: readonly MockWorkspaceFolderInfoT[];
  readonly workspaceLastModified: number;
  readonly promptResponses: readonly PromptResponsePair[];
  readonly codeResponses: readonly CodeResponsePair[];
  readonly testFlowResponses: readonly TestFlowResponsePair[];
  readonly trustedOrigins?: readonly string[];
}

interface RawConfig {
  readonly port?: unknown;
  readonly authtoken?: unknown;
  readonly workspaceFolders?: unknown;
  readonly workspaceLastModified?: unknown;
  readonly promptResponses?: unknown;
  readonly codeResponses?: unknown;
  readonly testFlowResponses?: unknown;
  readonly trustedOrigins?: unknown;
}

interface RawPromptResponsePair {
  readonly prompt?: unknown;
  readonly response?: unknown;
  readonly expectedCwd?: unknown;
  readonly expectedWorkFolders?: unknown;
}

interface RawCodeResponsePair {
  readonly projectName?: unknown;
  readonly expectedWorkFolders?: unknown;
  readonly filepath?: unknown;
  readonly typeName?: unknown;
  readonly code?: unknown;
}

interface RawTestFlowResponsePair {
  readonly projectName?: unknown;
  readonly expectedWorkFolders?: unknown;
  readonly workspaceFolder?: unknown;
  readonly filepath?: unknown;
  readonly group?: unknown;
  readonly testName?: unknown;
  readonly flow?: unknown;
  readonly delayMs?: unknown;
}

interface RawWorkspaceFolder {
  readonly name?: unknown;
  readonly uri?: unknown;
  readonly index?: unknown;
  readonly configuredAgents?: unknown;
  readonly subfolders?: unknown;
}

export function readConfig(configPath: string): MockConfig {
  const parsed: unknown = JSON.parse(fs.readFileSync(configPath, "utf8")) as unknown;
  if (!parsed || typeof parsed !== "object") logAndThrow("Mock config must be a JSON object.");
  const raw: RawConfig = parsed as RawConfig;
  // UNTRUST-ALLOW-NULLISH: Optional configuration fields are absent by design; checking undefined lets older config files omit them while still validating every supplied port.
  if (raw.port !== undefined && (typeof raw.port !== "number" || !Number.isSafeInteger(raw.port) || raw.port < 0 || raw.port > 65535)) logAndThrow("Mock config port must be an integer between 0 and 65535.");
  if (typeof raw.authtoken !== "string" || raw.authtoken.length === 0) logAndThrow("Mock config authtoken must be a non-empty string.");
  if (!Array.isArray(raw.workspaceFolders)) logAndThrow("Mock config workspaceFolders must be an array.");
  if (typeof raw.workspaceLastModified !== "number" || !Number.isSafeInteger(raw.workspaceLastModified) || raw.workspaceLastModified < 0) logAndThrow("Mock config workspaceLastModified must be a non-negative safe integer.");
  if (!Array.isArray(raw.promptResponses)) logAndThrow("Mock config promptResponses must be an array.");
  const workspaceFolders: MockWorkspaceFolderInfoT[] = raw.workspaceFolders.map(parseIndexedWorkspaceFolder);
  const promptResponses: PromptResponsePair[] = raw.promptResponses.map(parsePromptResponse);
  // UNTRUST-ALLOW-NULLISH: Code and test-flow fixtures are optional in older mock configuration files; when absent, the mock intentionally exposes empty fixture collections.
  if (raw.codeResponses !== undefined && !Array.isArray(raw.codeResponses)) logAndThrow('Mock config codeResponses must be an array.');
  const codeResponses: CodeResponsePair[] = (raw.codeResponses ?? []).map(parseCodeResponse);
  // UNTRUST-ALLOW-NULLISH: Test-flow fixtures are optional in older mock configuration files; an omitted collection means no generated-flow responses are configured.
  if (raw.testFlowResponses !== undefined && !Array.isArray(raw.testFlowResponses)) logAndThrow('Mock config testFlowResponses must be an array.');
  const testFlowResponses: TestFlowResponsePair[] = (raw.testFlowResponses ?? []).map(parseTestFlowResponse);
  // UNTRUST-ALLOW-NULLISH: Trusted origins may be omitted by older mock configurations; the mock server has a built-in default allowlist for that case.
  if (raw.trustedOrigins !== undefined && (!Array.isArray(raw.trustedOrigins) || raw.trustedOrigins.some((origin: unknown): boolean => typeof origin !== "string"))) logAndThrow("trustedOrigins must be an array of strings.");
  // UNTRUST-ALLOW-NULLISH: Port and trusted origins are optional public config values; omit those keys entirely when absent so consumers use their normal defaults.
  return {
    // UNTRUST-ALLOW-NULLISH: The configured port is optional for compatibility; omit this field only when absent so the network listener selects an ephemeral port.
    ...(raw.port === undefined ? {} : { port: raw.port as number }),
    authtoken: raw.authtoken,
    workspaceFolders,
    workspaceLastModified: raw.workspaceLastModified,
    promptResponses,
    codeResponses,
    testFlowResponses,
    // UNTRUST-ALLOW-NULLISH: Trusted origins remain omitted when not configured so the mock listener applies its built-in default allowlist instead of serializing an explicit empty or undefined value.
    ...(raw.trustedOrigins === undefined ? {} : { trustedOrigins: raw.trustedOrigins as string[] })
  };
}

function parseWorkspaceFolder(item: unknown, fallbackIndex: number): MockWorkspaceFolderInfoT {
  if (!item || typeof item !== "object") logAndThrow("Each workspace folder must be an object.");
  const folder: RawWorkspaceFolder = item as RawWorkspaceFolder;
  if (typeof folder.name !== "string" || typeof folder.uri !== "string") logAndThrow("Each workspace folder needs name and uri strings.");
  // UNTRUST-ALLOW-NULLISH: Workspace fixture indices may be omitted; the parser supplies the stable array position as the default index.
  if (folder.index !== undefined && (typeof folder.index !== "number" || !Number.isSafeInteger(folder.index) || folder.index < 0)) logAndThrow("Workspace folder index must be a non-negative safe integer.");
  // UNTRUST-ALLOW-NULLISH: Optional agent and subfolder arrays are omitted in simple workspace fixtures; the parser treats them as empty or leaves the property absent.
  if (folder.configuredAgents !== undefined && (!Array.isArray(folder.configuredAgents) || folder.configuredAgents.some((agent: unknown): boolean => typeof agent !== "string"))) logAndThrow("Workspace folder configuredAgents must be an array of strings.");
  if (folder.subfolders !== undefined && !Array.isArray(folder.subfolders)) logAndThrow("Workspace folder subfolders must be an array.");
  return {
    name: folder.name,
    uri: folder.uri,
    // UNTRUST-ALLOW-NULLISH: Workspace fixture indices may be omitted; using the folder's position in its containing array gives stable ordering without requiring every fixture to declare an index.
    index: folder.index === undefined ? fallbackIndex : folder.index,
    // UNTRUST-ALLOW-NULLISH: A workspace fixture without an explicit agent list represents a folder with no configured agents, so normalize this optional field to an empty list at the boundary.
    configuredAgents: folder.configuredAgents === undefined ? [] : folder.configuredAgents as string[],
    // UNTRUST-ALLOW-NULLISH: Omit nested folders when a workspace fixture does not declare them; this preserves the optional protocol property rather than inventing an empty list.
    ...(folder.subfolders === undefined ? {} : {
      subfolders: folder.subfolders.map(parseIndexedWorkspaceFolder)
    })
  };
}

function parsePromptResponse(item: unknown): PromptResponsePair {
  if (!item || typeof item !== "object") logAndThrow("Each prompt response must be an object.");
  const pair: RawPromptResponsePair = item as RawPromptResponsePair;
  if (typeof pair.prompt !== "string" || typeof pair.response !== "string") logAndThrow("Each prompt response needs prompt and response strings.");
  if (typeof pair.expectedCwd !== "string" || pair.expectedCwd.length === 0) logAndThrow("Each prompt response needs an expected cwd.");
  if (!isNonEmptyStringList(pair.expectedWorkFolders)) logAndThrow("Each prompt response needs expected work folders as non-empty paths.");
  return {
    prompt: pair.prompt,
    response: pair.response,
    expectedCwd: pair.expectedCwd,
    expectedWorkFolders: pair.expectedWorkFolders
  };
}

function parseCodeResponse(item: unknown): CodeResponsePair {
  if (!item || typeof item !== "object") logAndThrow("Each code response must be an object.");
  const pair: RawCodeResponsePair = item as RawCodeResponsePair;
  if (!isNonEmptyString(pair.projectName) || !isNonEmptyString(pair.filepath) || !isNonEmptyString(pair.typeName)) logAndThrow("Each code response needs projectName, filepath, and typeName strings.");
  if (!isNonEmptyStringList(pair.expectedWorkFolders)) logAndThrow("Each code response needs expected work folders as non-empty paths.");
  if (typeof pair.code !== "string" && !(Array.isArray(pair.code) && pair.code.every(isString))) logAndThrow("Each code response needs code text.");
  return {
    projectName: pair.projectName,
    expectedWorkFolders: pair.expectedWorkFolders,
    filepath: pair.filepath,
    typeName: pair.typeName,
    code: pair.code
  };
}

function parseTestFlowResponse(item: unknown): TestFlowResponsePair {
  if (!item || typeof item !== "object") logAndThrow("Each test flow response must be an object.");
  const pair: RawTestFlowResponsePair = item as RawTestFlowResponsePair;
  if (!isNonEmptyString(pair.projectName) || !isNonEmptyString(pair.workspaceFolder) || !isSafeTestFlowPath(pair.filepath) || !isNonEmptyString(pair.group) || !isNonEmptyString(pair.testName) || !isTestFlow(pair.flow)) logAndThrow("Each test flow response needs its project, workspace folder, relative path, test identity, and a valid flow.");
  if (!isNonEmptyStringList(pair.expectedWorkFolders)) logAndThrow("Each test flow response needs expected workspace folders as non-empty paths.");
  // UNTRUST-ALLOW-NULLISH: Delay is an optional fixture setting; absent delay means send the configured response immediately.
  if (pair.delayMs !== undefined && (typeof pair.delayMs !== "number" || !Number.isSafeInteger(pair.delayMs) || pair.delayMs < 0 || pair.delayMs > 30_000)) logAndThrow("Test flow response delayMs must be an integer between 0 and 30000.");
  const result: TestFlowResponsePair = {
    projectName: pair.projectName,
    expectedWorkFolders: pair.expectedWorkFolders,
    workspaceFolder: pair.workspaceFolder,
    filepath: pair.filepath,
    group: pair.group,
    testName: pair.testName,
    flow: pair.flow
  };
  // UNTRUST-ALLOW-NULLISH: Keep delayMs omitted when it is not configured so the mock server can distinguish immediate responses from delayed fixtures.
  if (pair.delayMs !== undefined) return { ...result, delayMs: pair.delayMs as number };
  return result;
}

function parseIndexedWorkspaceFolder(item: unknown, index: number): MockWorkspaceFolderInfoT {
  return parseWorkspaceFolder(item, index);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isNonEmptyStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item: unknown): boolean => isNonEmptyString(item));
}
