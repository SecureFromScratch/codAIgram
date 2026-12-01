import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const SERVER_LOG_FILE_PATH: string = resolve(import.meta.dirname, '..', '..', 'logs', 'server.log');

export type ServerRequestLogContext = {
  readonly requestId: string;
  readonly method: string;
  readonly path: string;
  readonly remoteAddress: string;
  readonly contentLength: string;
};

function describeValueShape(value: unknown, seen: WeakSet<object>): unknown {
  if (typeof value === 'object' && !value) return 'null';
  if (Array.isArray(value)) {
    const items: unknown[] = value.map((item: unknown) => describeValueShape(item, seen));
    return { array: items };
  }
  if (typeof value !== 'object') return typeof value;
  if (seen.has(value)) return 'circular-object';
  seen.add(value);
  const properties: [string, unknown][] = Object.entries(value).map(([key, item]: [string, unknown]) => [key, describeValueShape(item, seen)]);
  return { object: properties };
}

function errorDetails(error: unknown, depth: number = 0): unknown {
  if (depth > 4) return '[cause depth limit]';
  if (typeof error !== 'object' || error === null) return { valueType: typeof error, value: String(error) };
  const candidate = error as {
    name?: unknown;
    message?: unknown;
    stack?: unknown;
    code?: unknown;
    errno?: unknown;
    syscall?: unknown;
    status?: unknown;
    statusCode?: unknown;
    type?: unknown;
    source?: unknown;
    issues?: unknown;
    cause?: unknown;
  };
  const record: Record<string, unknown> = {
    name: typeof candidate.name === 'string' ? candidate.name : error.constructor?.name ?? 'UnknownError',
    message: typeof candidate.message === 'string' ? candidate.message : '[no error message]',
  };
  if (typeof candidate.stack === 'string') record.stack = candidate.stack;
  for (const key of ['code', 'errno', 'syscall', 'status', 'statusCode', 'type', 'source'] as const) {
    const value: unknown = candidate[key];
    if (typeof value === 'string' || typeof value === 'number') record[key] = value;
  }
  if (Array.isArray(candidate.issues)) {
    record.issues = candidate.issues.map((issue: unknown) => {
      if (typeof issue !== 'object' || issue === null) return { message: String(issue) };
      const issueDetails = issue as { path?: unknown; message?: unknown; code?: unknown };
      return {
        ...(Array.isArray(issueDetails.path) ? { path: issueDetails.path.map((item: unknown) => String(item)) } : {}),
        ...(typeof issueDetails.message === 'string' ? { message: issueDetails.message } : {}),
        ...(typeof issueDetails.code === 'string' ? { code: issueDetails.code } : {}),
      };
    });
  }
  if (candidate.cause !== undefined) record.cause = errorDetails(candidate.cause, depth + 1);
  return record;
}

function hasConnectionFailure(error: unknown, depth: number = 0): boolean {
  if (depth > 4 || typeof error !== 'object' || error === null) return false;
  const candidate = error as { code?: unknown; message?: unknown; cause?: unknown };
  const code: unknown = candidate.code;
  if (typeof code === 'string' && /^(?:ECONNRESET|ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EPIPE|UNAVAILABLE|DEADLINE_EXCEEDED)$/u.test(code)) return true;
  if (typeof code === 'number' && (code === 4 || code === 14)) return true;
  if (typeof candidate.message === 'string' && /(?:connection reset|connection refused|deadline exceeded|socket hang up|transport is closing)/iu.test(candidate.message)) return true;
  return candidate.cause !== undefined && hasConnectionFailure(candidate.cause, depth + 1);
}

function writeServerLog(level: 'INFO' | 'WARN' | 'ERROR', message: string, details?: unknown): void {
  const record: {
    timestamp: string;
    level: string;
    message: string;
    details?: unknown;
  } = { timestamp: new Date().toISOString(), level, message };
  if (details !== undefined) record.details = details instanceof Error ? { error: errorDetails(details) } : details;
  mkdirSync(dirname(SERVER_LOG_FILE_PATH), { recursive: true });
  appendFileSync(SERVER_LOG_FILE_PATH, `${JSON.stringify(record)}\n`, { encoding: 'utf8' });
}

function logError(message: string, error: unknown): void {
  writeServerLog('ERROR', message, error);
}

export function logServerReady(host: string, port: number): void {
  const message: string = `HTTP server ready to accept connections at http://${host}:${String(port)}`;
  writeServerLog('INFO', message);
  console.info(message);
}

export function logServerStartupFailure(error: Error): void {
  writeServerLog('ERROR', 'HTTP server failed to listen.', error);
  console.error('HTTP server failed to listen.', error);
}

export function logValueShape(label: string, value: unknown): void {
  const shape: unknown = describeValueShape(value, new WeakSet<object>());
  writeServerLog('INFO', `${label}: ${JSON.stringify(shape)}`);
}

export function logStorageValidationIssues(kind: string, issues: readonly unknown[], documentId: string = ''): void {
  writeServerLog('ERROR', `Storage validation failed: ${JSON.stringify({ kind, documentId, issues })}`);
}

// LEGACY HANDLING SHOULD BE REMOVED BY 2026/12/01 BY MIGRATING OLD STORAGE TO NEW FORMAT
export function warnLegacyPartialField(collection: string, documentId: string): void {
  writeServerLog('WARN', `Legacy isPartial field found in stored class: ${JSON.stringify({ collection, documentId })}`);
}
// LEGACY HANDLING SHOULD BE REMOVED BY 2026/12/01 BY MIGRATING OLD STORAGE TO NEW FORMAT

export function logAndThrow(error: Error): never {
  writeServerLog('WARN', error.message, error);
  // UNTRUST-ALLOW-UNLOGGED-THROW: This function has already logged the error at warning level; throwing the same error preserves the original stack for central error handling.
  throw error;
}

export function logServerRequestStarted(context: ServerRequestLogContext): void {
  writeServerLog('INFO', 'HTTP request received.', context);
}

export function logServerRequestFinished(context: ServerRequestLogContext, statusCode: number, durationMs: number, failureAlreadyLogged: boolean): void {
  const details = { ...context, statusCode, durationMs };
  if (statusCode >= 500) writeServerLog('ERROR', 'HTTP request completed with a server error.', details);
  else if (statusCode >= 400 && !failureAlreadyLogged) writeServerLog('WARN', 'HTTP request completed with a client error response.', details);
  else writeServerLog('INFO', 'HTTP request completed.', details);
}

export function logClientConnectionProblem(message: string, context: ServerRequestLogContext, error?: unknown): void {
  writeServerLog('WARN', message, { ...context, ...(error === undefined ? {} : { error: errorDetails(error) }) });
}

export function logUnhandledRequestError(error: unknown, context?: ServerRequestLogContext): void {
  const statusCode: unknown = typeof error === 'object' && error !== null && 'status' in error ? error.status : undefined;
  const level: 'WARN' | 'ERROR' = statusCode === 400 || statusCode === 413 || error instanceof SyntaxError ? 'WARN' : 'ERROR';
  const details = {
    ...(context ? { request: context } : {}),
    ...(context && hasConnectionFailure(error) ? { dependencyConnectionFailure: true } : {}),
    error: errorDetails(error),
  };
  writeServerLog(level, 'HTTP request failed before a successful response.', details);
}

export function logFirestoreOperationFailure(operation: string, error: unknown): void {
  writeServerLog('ERROR', 'Firestore operation failed.', {
    operation,
    connectionFailure: hasConnectionFailure(error),
    error: errorDetails(error),
  });
}

export async function loggedFetch(input: string | URL, options?: RequestInit): Promise<Response> {
  const url: URL = new URL(input);
  const destination: string = `${url.origin}${url.pathname}`;
  const method: string = options?.method ?? 'GET';
  writeServerLog('INFO', `HTTP ${method} ${destination}`);
  try {
    // UNTRUST-ALLOW-DIRECT-FETCH: This server HTTP wrapper is the single reviewed native fetch boundary and logs the sanitized destination, request method and outcome without exposing private request bodies.
    const response: Response = await fetch(input, options);
    writeServerLog('INFO', `HTTP ${method} ${destination} status=${response.status}`);
    return response;
  } catch (error: unknown) {
    logError(`HTTP ${method} ${destination} failed`, error);
    // UNTRUST-ALLOW-UNLOGGED-THROW: The server HTTP wrapper has already logged the request failure and rethrows the original value to preserve the native error for the caller.
    throw error;
  }
}
