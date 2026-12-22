interface PromptHistoryEntry {
  readonly when: string;
  readonly text: string;
}
interface AvailablePrompt {
  readonly availability: 'available';
  /** Additional archival fields are retained as data and are not interpreted. */
  readonly [archivedField: string]: unknown;
  readonly history: readonly PromptHistoryEntry[];
}

interface UnavailablePrompt {
  readonly availability: 'unavailable';
  readonly reason: string;
  readonly history: readonly PromptHistoryEntry[];
}

export interface TestCaseMetadata {
  readonly title: string;
  readonly testType?: 'webapi' | 'internalApi' | 'playwright' | 'vscodeApiMock' | 'vscodeHostIntegration';
  readonly prompt: AvailablePrompt | UnavailablePrompt;
}
