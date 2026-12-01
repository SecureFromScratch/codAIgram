import type * as vscode from "vscode";
import type { CodexThreadMappingStoreContract } from "./codexThreads";

const STORAGE_KEY: string = "codaigramBridge.codexThreadMappings";
type StoredMappingT = readonly [string, string];

export function createCodexThreadMappingStore(state: vscode.Memento): CodexThreadMappingStoreContract {
  return new CodexThreadMappingStore(state);
}

class CodexThreadMappingStore implements CodexThreadMappingStoreContract {
  readonly #state: vscode.Memento;

  public constructor(state: vscode.Memento) {
    this.#state = state;
  }

  public read(conversationId: string): string | undefined {
    const mappings: readonly StoredMappingT[] = this.#state.get<readonly StoredMappingT[]>(STORAGE_KEY, []);
    let found: string | undefined;
    for (let index: number = 0; index < mappings.length; index += 1) {
      const current: StoredMappingT = mappings[index];
      if (current[0] === conversationId) found = current[1];
    }
    return found;
  }

  public write(conversationId: string, threadId: string): void {
    const mappings: StoredMappingT[] = this.#state.get<readonly StoredMappingT[]>(STORAGE_KEY, []).filter((mapping: StoredMappingT): boolean => mapping[0] !== conversationId);
    mappings.push([conversationId, threadId]);
    void this.#state.update(STORAGE_KEY, mappings);
  }
}
