import type { Readable, Writable } from "node:stream";
import { err, ok, Result } from "neverthrow";

export interface CodexClientInfo {
  readonly name: string;
  readonly title: string;
  readonly version: string;
}

export type CodexInitializeErrorT = "write_failed" | "process_closed" | "invalid_response" | "initialize_failed";

interface JsonRpcResponse {
  readonly id: number;
  readonly result?: unknown;
  readonly error?: unknown;
}

export async function initializeCodexAppServer(stdin: Writable, stdout: Readable, clientInfo: CodexClientInfo): Promise<Result<unknown, CodexInitializeErrorT>> {
  const request: string = JSON.stringify({ id: 1, method: "initialize", params: { clientInfo } }) + "\n";
  const writeRequest = (): boolean => stdin.write(request);
  const written: Result<boolean, string> = Result.fromThrowable(writeRequest, () => "write_failed")();
  if (written.isErr() || written.value === false) return err("write_failed");
  const response: Result<JsonRpcResponse, CodexInitializeErrorT> = await readResponse(stdout);
  if (response.isErr()) return err(response.error);
  if ("error" in response.value) return err("initialize_failed");
  if (response.value.id !== 1) return err("invalid_response");
  if (!("result" in response.value)) return err("invalid_response");
  const writeInitialized = (): boolean => stdin.write(JSON.stringify({ method: "initialized", params: {} }) + "\n");
  const initialized: Result<boolean, string> = Result.fromThrowable(writeInitialized, () => "write_failed")();
  if (initialized.isErr() || initialized.value === false) return err("write_failed");
  return ok(response.value.result);
}

function readResponse(stdout: Readable): Promise<Result<JsonRpcResponse, CodexInitializeErrorT>> {
  return new Promise((resolve) => new JsonRpcResponseReader(stdout, resolve).start());
}

class JsonRpcResponseReader {
  readonly #stdout: Readable;
  readonly #resolve: (result: Result<JsonRpcResponse, CodexInitializeErrorT>) => void;
  #buffer: string = "";
  readonly #onData: (chunk: Buffer | string) => void;
  readonly #onClose: () => void;

  public constructor(stdout: Readable, resolve: (result: Result<JsonRpcResponse, CodexInitializeErrorT>) => void) {
    this.#stdout = stdout;
    this.#resolve = resolve;
    this.#onData = this.handleData.bind(this);
    this.#onClose = this.handleClose.bind(this);
  }

  public start(): void {
    this.#stdout.on("data", this.#onData);
    this.#stdout.once("close", this.#onClose);
  }

  private handleData(chunk: Buffer | string): void {
    this.#buffer += chunk.toString();
    const newline: number = this.#buffer.indexOf("\n");
    if (newline < 0) return;
    const line: string = this.#buffer.slice(0, newline);
    this.#stdout.removeListener("data", this.#onData);
    const parsed: Result<unknown, string> = Result.fromThrowable((): unknown => JSON.parse(line) as unknown, (): string => "invalid_response")();
    if (parsed.isErr() || !parsed.value || typeof parsed.value !== "object") {
      this.#resolve(err("invalid_response"));
      return;
    }
    this.#resolve(ok(parsed.value as JsonRpcResponse));
  }

  private handleClose(): void {
    this.#stdout.removeListener("data", this.#onData);
    this.#resolve(err("process_closed"));
  }
}
