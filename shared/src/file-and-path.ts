import { PUBLIC, PublicDisclosure, ValidatedRegex, ValidatedString, ValidationError, vv, type VVInfer } from '@untrust/vv/zod';
import { err, ok, type Result } from 'neverthrow';

const WINDOWS_INVALID_FILE_NAME_CHARACTERS: RegExp = /[<>:"/\\|?*\u0000-\u001f\u007f]/u;
const UNICODE_FILE_NAME_CHARACTERS: RegExp = /^[\p{L}\p{N}\p{P}\p{Zs}]+$/u;

export const RELATIVE = 'relative';
export const ABSOLUTE = 'absolute';
export const ANY_PATH = 'any';

type PathKindT = typeof RELATIVE | typeof ABSOLUTE | typeof ANY_PATH;

// Typical values: "class-inventory-api", "v4-mini", "app_storage"
export class FileName extends ValidatedRegex<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 200, PUBLIC); }

  protected regexp() { return /^[A-Za-z0-9][A-Za-z0-9_.-]*$/u; }
  protected validityDescription() { return 'Must start with an alphanumeric character, followed by letters, digits, underscores, dots, or dashes.'; }
}

export type ComponentNameT = FileName | '';
export const vv_ComponentName = vv.union([FileName, vv.enum([''])]);

// Typical values: "example", "example with spaces"
export class SingleFolderName extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 200, PUBLIC); }
  protected normalizeOrError(value: string): Result<string, ValidationError> {
    return isSafeFolderName(value) ? ok(value) : err(new ValidationError(value, this.validityDescription()));
  }
  protected validityDescription(): string { return 'Must contain Unicode letters, numbers, spaces, and filename punctuation; path separators, reserved filename characters, repeated dots, and trailing dots are not allowed.'; }
}

// Typical values: "src/app.ts", "C:\\src\\app.ts", "/workspace/app.ts"
export class Filepath extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 1024, PUBLIC); }
  protected normalizeOrError(value: string): Result<string, ValidationError> {
    return isSafePath(value, ANY_PATH) ? ok(value) : err(new ValidationError(value, this.validityDescription()));
  }
  protected validityDescription(): string { return 'Must be a safe relative or absolute path without traversal segments.'; }
}

// Typical values: "src/app.ts", "C:\\src\\app.ts"
export const vv_SourcePath = vv.val(Filepath);
export type SourcePathT = VVInfer<typeof vv_SourcePath>;

/** Definition location for a class that is not backed by a source file. */
export const vv_ClassDefinitionLocation = vv.union([vv.enum(['editor']), vv_SourcePath]);
export type ClassDefinitionLocationT = VVInfer<typeof vv_ClassDefinitionLocation>;
export const vv_ClassDefinitionLocationOrEmpty = vv.union([vv_ClassDefinitionLocation, vv.enum([''])]);

// Typical values: "", "src/app.ts"
export const vv_SourcePathOrEmpty = vv.union([vv.enum(['']), Filepath]);

// Typical values: "src/app.ts", "packages/client/index.ts"
export class RelativePath extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 1024, PUBLIC); }
  protected normalizeOrError(value: string): Result<string, ValidationError> {
    return isSafePath(value, RELATIVE) ? ok(value) : err(new ValidationError(value, this.validityDescription()));
  }
  protected validityDescription() { return 'Must be a safe relative path without traversal segments.'; }
}

export const vv_ScannedFolderPath: typeof vv_SourcePath = vv_SourcePath;

export function isSafePath(value: string, kind: PathKindT): boolean {
  if (value.length > 1024) return false;
  if (kind === RELATIVE) return isSafeRelativePath(value);
  if (kind === ABSOLUTE) return isSafeAbsolutePath(value);
  return isSafeRelativePath(value) || isSafeAbsolutePath(value);
}

export function isSafeFolderName(value: string): boolean {
  return value.length <= 200 && isSafeFileNameSegment(value);
}

function isSafeRelativePath(value: string): boolean {
  if (value.startsWith('/') || value.endsWith('/') || value.startsWith('\\') || value.endsWith('\\')) return false;
  return value.split(/[\\/]/u).every(isSafeFileNameSegment);
}

function isSafeAbsolutePath(value: string): boolean {
  if (value.endsWith('/') || value.endsWith('\\')) return false;
  if (value.startsWith('/')) return value.slice(1).split('/').every(isSafeFileNameSegment);
  if (value.startsWith('\\\\')) return value.slice(2).split(/[\\/]/u).every(isSafeFileNameSegment);
  const drivePath: RegExpMatchArray | '' = value.match(/^([A-Za-z]):[\\/](.*)$/u) || '';
  if (!drivePath) return false;
  const pathSegments: string = drivePath[2] || '';
  return pathSegments.split(/[\\/]/u).every(isSafeFileNameSegment);
}

function isSafeFileNameSegment(value: string): boolean {
  return value.length > 0
    && value !== '.'
    && value !== '..'
    && !value.includes('..')
    && !value.endsWith('.')
    && !value.endsWith(' ')
    && !WINDOWS_INVALID_FILE_NAME_CHARACTERS.test(value)
    && UNICODE_FILE_NAME_CHARACTERS.test(value);
}
