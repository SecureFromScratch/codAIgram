export interface PromptHistoryEntry {
  readonly when: string;
  readonly text: string;
}

export type TestTypeT = 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
export type PromptHistoryEntryT = PromptHistoryEntry;

export interface WorkspaceRelativeFile {
  readonly workspaceFolder: string;
  readonly path: string;
}
export type WorkspaceRelativeFileT = WorkspaceRelativeFile;

export type TestFlowFileT = WorkspaceRelativeFileT;

export interface ScannedTestCase {
  readonly group: string;
  readonly name: string;
  readonly description: string;
  readonly prompt: string;
  readonly prompts: readonly PromptHistoryEntryT[];
  readonly testType?: TestTypeT;
  readonly sourceFile?: WorkspaceRelativeFileT;
  readonly modifiedAt?: string;
  readonly flowFile?: TestFlowFileT;
}
export type ScannedTestCaseT = ScannedTestCase;

export interface TestScanResult {
  readonly groups: readonly string[];
  readonly cases: readonly ScannedTestCaseT[];
}
export type TestScanResultT = TestScanResult;
