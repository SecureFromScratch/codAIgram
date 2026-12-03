interface PromptHistoryEntry {
  readonly when: string;
  readonly text: string;
}

export type PromptHistoryEntryT = PromptHistoryEntry;

interface AvailablePrompt {
  readonly availability: 'available';
  /** Additional archival fields are retained as data and are not interpreted. */
  readonly [archivedField: string]: unknown;
  readonly history: readonly PromptHistoryEntry[];
}

export type AvailablePromptT = AvailablePrompt;

interface UnavailablePrompt {
  readonly availability: 'unavailable';
  readonly reason: string;
  readonly history: readonly PromptHistoryEntry[];
}

export type UnavailablePromptT = UnavailablePrompt;

export interface TestCaseMetadata {
  readonly title: string;
  readonly testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  readonly prompt: AvailablePrompt | UnavailablePrompt;
}

export type TestCaseMetadataT = TestCaseMetadata;
