export interface PromptHistoryEntry {
  readonly when: string;
  readonly text: string;
}

export type TestTypeT = 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
export interface WorkspaceRelativeFile {
  readonly workspaceFolder: string;
  readonly path: string;
}
export interface ScannedTestCase {
  readonly group: string;
  readonly name: string;
  readonly description: string;
  readonly prompt: string;
  readonly prompts: readonly PromptHistoryEntry[];
  readonly testType?: TestTypeT;
  readonly sourceFile?: WorkspaceRelativeFile;
  readonly modifiedAt?: string;
  readonly flowFile?: WorkspaceRelativeFile;
}
export interface TestScanResult {
  readonly groups: readonly string[];
  readonly cases: readonly ScannedTestCase[];
}
