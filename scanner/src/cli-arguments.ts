import fs from 'node:fs';
import path from 'node:path';
import { logAndThrow } from './scanner_utils.js';

export type FileTypeT = 'test' | 'class';
export const FILE_TYPE_TEST: FileTypeT = 'test';
export const FILE_TYPE_CLASS: FileTypeT = 'class';

export interface CliArguments {
  readonly rootPaths: readonly string[];
  readonly projectName: string;
  readonly fileTypes: readonly FileTypeT[];
  readonly slowtrace: SlowtraceModeT;
  readonly serverUrl?: string;
}
export type CliArgumentsT = CliArguments;
export type SlowtraceModeT = 'enabled' | 'disabled';

const PROJECT_NAME_PATTERN: RegExp = /^[A-Za-z][A-Za-z0-9_-]{0,99}$/u;
const SCANNER_USAGE: string = 'Usage: scanner <project-name> <folder[,folder...]> --types <test|class|test,class> [--server-url <url>] [--slowtrace] [--logfile <path>]';

export function parseScannerArguments(argumentsList: readonly string[]): CliArgumentsT {
  if (argumentsList.length < 2) return usageError('Scanner requires a project name and at least one scan folder.');
  const projectName: string = argumentsList[0]!;
  const rootArgument: string = argumentsList[1]!;
  if (!PROJECT_NAME_PATTERN.test(projectName)) return usageError('Project name must start with a letter and contain only letters, digits, hyphens, or underscores.');
  const folders: string[] = rootArgument.split(',').map((folder: string): string => folder.trim());
  if (folders.some((folder: string): boolean => !folder)) return usageError('Every scan folder must be nonempty.');
  const candidates: string[] = Array.from(new Set(folders.map((folder: string): string => path.resolve(folder))));
  for (const candidate of candidates) {
    if (!fs.statSync(candidate).isDirectory()) return usageError(`Scan folder is not a directory: ${candidate}`);
  }
  const rootPaths: string[] = candidates.filter((candidate: string): boolean => !candidates.some((other: string): boolean => other !== candidate && isInsideDirectory(candidate, other)));
  let typeNames: string[] | undefined;
  let serverUrl: string = '';
  let slowtrace: SlowtraceModeT = 'disabled';
  for (let index: number = 2; index < argumentsList.length; index += 1) {
    const argument: string = argumentsList[index]!;
    if (argument === '--types') {
      const typeArgument: string | undefined = argumentsList[index + 1];
      if (!typeArgument || typeArgument.startsWith('--')) return usageError('--types requires test, class, or a comma-separated combination such as test,class.');
      typeNames = typeArgument.split(',').map((item: string): string => item.trim());
      index += 1;
      continue;
    }
    if (argument === '--server-url') {
      const serverUrlArgument: string | undefined = argumentsList[index + 1];
      if (!serverUrlArgument || serverUrlArgument.startsWith('--')) return usageError('--server-url requires a URL.');
      if (!URL.canParse(serverUrlArgument)) return usageError('--server-url requires a valid URL.');
      serverUrl = serverUrlArgument;
      index += 1;
      continue;
    }
    if (argument === '--slowtrace') {
      slowtrace = 'enabled';
      continue;
    }
    if (argument === '--logfile') {
      const logFileArgument: string | undefined = argumentsList[index + 1];
      if (!logFileArgument || logFileArgument.startsWith('--')) return usageError('--logfile requires a file name.');
      index += 1;
      continue;
    }
    return usageError(`Unknown scanner argument: ${argument}`);
  }
  if (!typeNames) return usageError('The --types flag is required.');
  if (typeNames.length === 0 || typeNames.some((item: string): boolean => item !== FILE_TYPE_TEST && item !== FILE_TYPE_CLASS))
    return usageError('--types must be test, class, or a comma-separated combination such as test,class.');
  const fileTypes: readonly FileTypeT[] = typeNames.map((item: string): FileTypeT => item === FILE_TYPE_TEST ? FILE_TYPE_TEST : FILE_TYPE_CLASS);
  if (serverUrl === '') return { rootPaths, projectName, fileTypes, slowtrace };
  return { rootPaths, projectName, fileTypes, serverUrl, slowtrace };
}

function usageError(reason: string): never {
  return logAndThrow(new Error(`${reason}\n${SCANNER_USAGE}`));
}

function isInsideDirectory(candidate: string, parent: string): boolean {
  const relative: string = path.relative(parent, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}
