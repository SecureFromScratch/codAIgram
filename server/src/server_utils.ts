import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const SERVER_LOG_FILE_PATH: string = resolve(import.meta.dirname, '..', '..', 'logs', 'server.log');

function isNonNullObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}

function isDefined<T>(value: T | undefined): value is T {
  return value !== undefined;
}

export interface ServerRequestLogContext {
  readonly requestId: string;
  readonly method: string;
  readonly path: string;
  readonly remoteAddress: string;
  readonly contentLength: string;
}

interface IssueDetails {
  path?: unknown;
  message?: unknown;
  code?: unknown;
}

interface ValidatedIssueDetails {
  code?: string;
  message?: string;
  path?: string[];
}

interface ErrorCandidate {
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
}

interface ConnectionErrorCandidate {
  code?: unknown;
  message?: unknown;
  cause?: unknown;
}

interface ErrorDetailsRecord {
  name: unknown;
  message: unknown;
  stack?: unknown;
  code?: string | number;
  errno?: string | number;
  syscall?: string | number;
  status?: string | number;
  statusCode?: string | number;
  type?: string | number;
  source?: string | number;
  issues?: unknown;
  cause?: unknown;
}

type LogLevelT = 'INFO' | 'WARN' | 'ERROR';

interface RequestFinishedDetails {
  statusCode: number;
  durationMs: number;
  requestId: string;
  method: string;
  path: string;
  remoteAddress: string;
  contentLength: string;
}

interface ServerLogRecord {
  timestamp: string;
  level: string;
  message: string;
  details?: unknown;
}

interface ClientConnectionDetails extends ServerRequestLogContext {
  error?: unknown;
}

interface UnhandledRequestDetails {
  error: unknown;
  dependencyConnectionFailure?: true;
  request?: ServerRequestLogContext;
}

function describeValueShape(value: unknown, seen: WeakSet<object>): unknown {
  if (typeof value === 'object' && !value) return 'null';
  if (Array.isArray(value)) {
    const items: unknown[] = value.map((item: unknown) : unknown => describeValueShape(item, seen));
    return { array: items };
  }
  if (typeof value !== 'object') return typeof value;
  if (seen.has(value)) return 'circular-object';
  seen.add(value);
  const properties: [string, unknown][] = Object.entries(value).map(([key, item]: [string, unknown]) : [string, unknown] => [key, describeValueShape(item, seen)]);
  return { object: properties };
}

function errorDetails(error: unknown, depth: number = 0): unknown {
  if (depth > 4) return '[cause depth limit]';
  if (!isNonNullObject(error)) return { valueType: typeof error, value: String(error) };
  const candidate: ErrorCandidate = error as ErrorCandidate;
  const record: ErrorDetailsRecord = {
    name: typeof candidate.name === 'string' ? candidate.name : error.constructor?.name ?? 'UnknownError',
    message: typeof candidate.message === 'string' ? candidate.message : '[no error message]',
  };
  if (typeof candidate.stack === 'string') record.stack = candidate.stack;
  if (typeof candidate.code === 'string' || typeof candidate.code === 'number') record.code = candidate.code;
  if (typeof candidate.errno === 'string' || typeof candidate.errno === 'number') record.errno = candidate.errno;
  if (typeof candidate.syscall === 'string' || typeof candidate.syscall === 'number') record.syscall = candidate.syscall;
  if (typeof candidate.status === 'string' || typeof candidate.status === 'number') record.status = candidate.status;
  if (typeof candidate.statusCode === 'string' || typeof candidate.statusCode === 'number') record.statusCode = candidate.statusCode;
  if (typeof candidate.type === 'string' || typeof candidate.type === 'number') record.type = candidate.type;
  if (typeof candidate.source === 'string' || typeof candidate.source === 'number') record.source = candidate.source;
  if (Array.isArray(candidate.issues)) {
    const issues: ValidatedIssueDetails[] = [];
    for (const issue of candidate.issues) {
      if (!isNonNullObject(issue)) {
        issues.push({ message: String(issue) });
        continue;
      }
      const issueDetails: IssueDetails = issue as IssueDetails;
      const result: ValidatedIssueDetails = {};
      if (Array.isArray(issueDetails.path)) result.path = issueDetails.path.map((item: unknown) : string => String(item));
      if (typeof issueDetails.message === 'string') result.message = issueDetails.message;
      if (typeof issueDetails.code === 'string') result.code = issueDetails.code;
      issues.push(result);
    }
    record.issues = issues;
  }
  if (candidate.cause !== undefined) record.cause = errorDetails(candidate.cause, depth + 1);
  return record;
}

function hasConnectionFailure(error: unknown, depth: number = 0): boolean {
  if (depth > 4 || !isNonNullObject(error)) return false;
  const candidate: ConnectionErrorCandidate = error as ConnectionErrorCandidate;
  const code: unknown = candidate.code;
  if (typeof code === 'string' && /^(?:ECONNRESET|ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EPIPE|UNAVAILABLE|DEADLINE_EXCEEDED)$/u.test(code)) return true;
  if (typeof code === 'number' && (code === 4 || code === 14)) return true;
  if (typeof candidate.message === 'string' && /(?:connection reset|connection refused|deadline exceeded|socket hang up|transport is closing)/iu.test(candidate.message)) return true;
  return candidate.cause !== undefined && hasConnectionFailure(candidate.cause, depth + 1);
}

function writeServerLog(level: 'INFO' | 'WARN' | 'ERROR', message: string, details?: unknown): void {
  const record: ServerLogRecord = { timestamp: new Date().toISOString(), level, message };
  if (isDefined(details)) record.details = details instanceof Error ? { error: errorDetails(details) } : details;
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

export function logAndThrow(error: Error): never {
  writeServerLog('WARN', error.message, error);
  // UNTRUST-ALLOW-UNLOGGED-THROW: This function has already logged the error at warning level; throwing the same error preserves the original stack for central error handling.
  throw error;
}

export function logServerRequestStarted(context: ServerRequestLogContext): void {
  writeServerLog('INFO', 'HTTP request received.', context);
}

export function logServerRequestFinished(context: ServerRequestLogContext, statusCode: number, durationMs: number, failureAlreadyLogged: boolean): void {
  const details: RequestFinishedDetails = {
    statusCode,
    durationMs,
    requestId: context.requestId,
    method: context.method,
    path: context.path,
    remoteAddress: context.remoteAddress,
    contentLength: context.contentLength,
  };
  if (statusCode >= 500) writeServerLog('ERROR', 'HTTP request completed with a server error.', details);
  else if (statusCode >= 400 && !failureAlreadyLogged) writeServerLog('WARN', 'HTTP request completed with a client error response.', details);
  else writeServerLog('INFO', 'HTTP request completed.', details);
}

export function logClientConnectionProblem(message: string, context: ServerRequestLogContext, error?: unknown): void {
  const details: ClientConnectionDetails = {
    requestId: context.requestId,
    method: context.method,
    path: context.path,
    remoteAddress: context.remoteAddress,
    contentLength: context.contentLength,
  };
  if (isDefined(error)) details.error = errorDetails(error);
  writeServerLog('WARN', message, details);
}

export function logUnhandledRequestError(error: unknown, context?: ServerRequestLogContext): void {
  let statusCode: unknown;
  if (isNonNullObject(error) && 'status' in error) statusCode = error.status;
  const level: LogLevelT = statusCode === 400 || statusCode === 413 || error instanceof SyntaxError ? 'WARN' : 'ERROR';
  const details: UnhandledRequestDetails = { error: errorDetails(error) };
  if (context) details.request = context;
  if (context && hasConnectionFailure(error)) details.dependencyConnectionFailure = true;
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
