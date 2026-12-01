import * as fs from "node:fs";
import { isSafeTestFlowPath, isTestFlow } from "@codaigram/bridge-protocol";
import type { TestFlow, WorkspaceFolderInfo } from "@codaigram/bridge-protocol";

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

export function readConfig(configPath: string): MockConfig {
  const parsed: unknown = JSON.parse(fs.readFileSync(configPath, "utf8")) as unknown;
  if (!parsed || typeof parsed !== "object") throw new Error("Mock config must be a JSON object.");
  const raw: RawConfig = parsed as RawConfig;
  if (raw.port !== undefined && (typeof raw.port !== "number" || !Number.isSafeInteger(raw.port) || raw.port < 0 || raw.port > 65535)) throw new Error("Mock config port must be an integer between 0 and 65535.");
  if (typeof raw.authtoken !== "string" || raw.authtoken.length === 0) throw new Error("Mock config authtoken must be a non-empty string.");
  if (!Array.isArray(raw.workspaceFolders)) throw new Error("Mock config workspaceFolders must be an array.");
  if (typeof raw.workspaceLastModified !== "number" || !Number.isSafeInteger(raw.workspaceLastModified) || raw.workspaceLastModified < 0) throw new Error("Mock config workspaceLastModified must be a non-negative safe integer.");
  if (!Array.isArray(raw.promptResponses)) throw new Error("Mock config promptResponses must be an array.");
  const workspaceFolders: MockWorkspaceFolderInfoT[] = raw.workspaceFolders.map((item: unknown, index: number) => parseWorkspaceFolder(item, index));
  const promptResponses: PromptResponsePair[] = raw.promptResponses.map((item: unknown) => {
    if (!item || typeof item !== "object") throw new Error("Each prompt response must be an object.");
    const pair: { readonly prompt?: unknown; readonly response?: unknown; readonly expectedCwd?: unknown; readonly expectedWorkFolders?: unknown } = item as { readonly prompt?: unknown; readonly response?: unknown; readonly expectedCwd?: unknown; readonly expectedWorkFolders?: unknown };
    if (typeof pair.prompt !== "string" || typeof pair.response !== "string") throw new Error("Each prompt response needs prompt and response strings.");
    if (typeof pair.expectedCwd !== "string" || pair.expectedCwd.length === 0) throw new Error("Each prompt response needs an expected cwd.");
    if (!Array.isArray(pair.expectedWorkFolders) || pair.expectedWorkFolders.some((folder: unknown) => typeof folder !== "string" || folder.length === 0)) throw new Error("Each prompt response needs expected work folders as non-empty paths.");
    return {
      prompt: pair.prompt,
      response: pair.response,
      expectedCwd: pair.expectedCwd,
      expectedWorkFolders: pair.expectedWorkFolders as string[]
    };
  });
  if (raw.codeResponses !== undefined && !Array.isArray(raw.codeResponses)) throw new Error('Mock config codeResponses must be an array.');
  const codeResponses: CodeResponsePair[] = (raw.codeResponses ?? []).map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Each code response must be an object.');
    const pair: { readonly projectName?: unknown; readonly expectedWorkFolders?: unknown; readonly filepath?: unknown; readonly typeName?: unknown; readonly code?: unknown } = item as { readonly projectName?: unknown; readonly expectedWorkFolders?: unknown; readonly filepath?: unknown; readonly typeName?: unknown; readonly code?: unknown };
    if (typeof pair.projectName !== 'string' || pair.projectName.length === 0 || typeof pair.filepath !== 'string' || pair.filepath.length === 0 || typeof pair.typeName !== 'string' || pair.typeName.length === 0) throw new Error('Each code response needs projectName, filepath, and typeName strings.');
    if (!Array.isArray(pair.expectedWorkFolders) || pair.expectedWorkFolders.some((folder: unknown) => typeof folder !== 'string' || folder.length === 0)) throw new Error('Each code response needs expected work folders as non-empty paths.');
    if (typeof pair.code !== 'string' && !(Array.isArray(pair.code) && pair.code.every((snippet: unknown) => typeof snippet === 'string'))) throw new Error('Each code response needs code text.');
    return {
      projectName: pair.projectName,
      expectedWorkFolders: pair.expectedWorkFolders as string[],
      filepath: pair.filepath,
      typeName: pair.typeName,
      code: pair.code as string | readonly string[],
    };
  });
  if (raw.testFlowResponses !== undefined && !Array.isArray(raw.testFlowResponses)) throw new Error('Mock config testFlowResponses must be an array.');
  const testFlowResponses: TestFlowResponsePair[] = (raw.testFlowResponses ?? []).map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Each test flow response must be an object.');
    const pair: { readonly projectName?: unknown; readonly expectedWorkFolders?: unknown; readonly workspaceFolder?: unknown; readonly filepath?: unknown; readonly group?: unknown; readonly testName?: unknown; readonly flow?: unknown; readonly delayMs?: unknown } = item as { readonly projectName?: unknown; readonly expectedWorkFolders?: unknown; readonly workspaceFolder?: unknown; readonly filepath?: unknown; readonly group?: unknown; readonly testName?: unknown; readonly flow?: unknown; readonly delayMs?: unknown };
    if (typeof pair.projectName !== 'string' || pair.projectName.length === 0 || typeof pair.workspaceFolder !== 'string' || pair.workspaceFolder.length === 0 || !isSafeTestFlowPath(pair.filepath) || typeof pair.group !== 'string' || pair.group.length === 0 || typeof pair.testName !== 'string' || pair.testName.length === 0 || !isTestFlow(pair.flow)) throw new Error('Each test flow response needs its project, workspace folder, relative path, test identity, and a valid flow.');
    if (!Array.isArray(pair.expectedWorkFolders) || pair.expectedWorkFolders.some((folder: unknown) => typeof folder !== 'string' || folder.length === 0)) throw new Error('Each test flow response needs expected workspace folders as non-empty paths.');
    if (pair.delayMs !== undefined && (typeof pair.delayMs !== 'number' || !Number.isSafeInteger(pair.delayMs) || pair.delayMs < 0 || pair.delayMs > 30_000)) throw new Error('Test flow response delayMs must be an integer between 0 and 30000.');
    return {
      projectName: pair.projectName,
      expectedWorkFolders: pair.expectedWorkFolders as string[],
      workspaceFolder: pair.workspaceFolder,
      filepath: pair.filepath,
      group: pair.group,
      testName: pair.testName,
      flow: pair.flow,
      ...(pair.delayMs === undefined ? {} : { delayMs: pair.delayMs as number }),
    };
  });
  if (raw.trustedOrigins !== undefined && (!Array.isArray(raw.trustedOrigins) || raw.trustedOrigins.some((origin: unknown) => typeof origin !== "string"))) throw new Error("trustedOrigins must be an array of strings.");
  return {
    ...(raw.port === undefined ? {} : { port: raw.port as number }),
    authtoken: raw.authtoken,
    workspaceFolders,
    workspaceLastModified: raw.workspaceLastModified,
    promptResponses,
    codeResponses,
    testFlowResponses,
    ...(raw.trustedOrigins === undefined ? {} : { trustedOrigins: raw.trustedOrigins as string[] })
  };
}

function parseWorkspaceFolder(item: unknown, fallbackIndex: number): MockWorkspaceFolderInfoT {
  if (!item || typeof item !== "object") throw new Error("Each workspace folder must be an object.");
  const folder: { readonly name?: unknown; readonly uri?: unknown; readonly index?: unknown; readonly configuredAgents?: unknown; readonly subfolders?: unknown } = item as {
    readonly name?: unknown;
    readonly uri?: unknown;
    readonly index?: unknown;
    readonly configuredAgents?: unknown;
    readonly subfolders?: unknown;
  };
  if (typeof folder.name !== "string" || typeof folder.uri !== "string") throw new Error("Each workspace folder needs name and uri strings.");
  if (folder.index !== undefined && (typeof folder.index !== "number" || !Number.isSafeInteger(folder.index) || folder.index < 0)) throw new Error("Workspace folder index must be a non-negative safe integer.");
  if (folder.configuredAgents !== undefined && (!Array.isArray(folder.configuredAgents) || folder.configuredAgents.some((agent: unknown) => typeof agent !== "string"))) throw new Error("Workspace folder configuredAgents must be an array of strings.");
  if (folder.subfolders !== undefined && !Array.isArray(folder.subfolders)) throw new Error("Workspace folder subfolders must be an array.");
  return {
    name: folder.name,
    uri: folder.uri,
    index: folder.index === undefined ? fallbackIndex : folder.index,
    configuredAgents: folder.configuredAgents === undefined ? [] : folder.configuredAgents as string[],
    ...(folder.subfolders === undefined ? {} : { subfolders: folder.subfolders.map((subfolder: unknown, index: number) => parseWorkspaceFolder(subfolder, index)) }),
  };
}
