export type PromptHistoryEntryT = { readonly when: string; readonly text: string };

export type WorkspaceRelativeFileT = { readonly workspaceFolder: string; readonly path: string };

export type TestFlowFileT = WorkspaceRelativeFileT;

export type ScannedTestCaseT = {
  readonly group: string;
  readonly name: string;
  readonly description: string;
  readonly prompt: string;
  readonly prompts: readonly PromptHistoryEntryT[];
  readonly sourceFile?: WorkspaceRelativeFileT;
  readonly modifiedAt?: string;
  readonly flowFile?: TestFlowFileT;
}

export type TestScanResultT = {
  readonly groups: readonly string[];
  readonly cases: readonly ScannedTestCaseT[];
}
