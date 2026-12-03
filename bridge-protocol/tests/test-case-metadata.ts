export interface TestPromptHistoryEntry {
  readonly when: string;
  readonly text: string;
}

export interface TestPromptMetadata {
  readonly availability: "available";
  readonly history: readonly TestPromptHistoryEntry[];
}

export interface ProtocolTestCaseMetadata {
  readonly title: string;
  readonly testType: "internalApi";
  readonly prompt: TestPromptMetadata;
}
