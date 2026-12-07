import * as fs from "node:fs";
import * as path from "node:path";

export interface ScannedTestCase {
  readonly group: string;
  readonly name: string;
  readonly description: string;
  readonly prompt: string;
  readonly prompts: readonly { readonly when: string; readonly text: string }[];
}

export interface TestScanResult {
  readonly groups: readonly string[];
  readonly cases: readonly ScannedTestCase[];
}

export interface ScannedMethodOverload {
  readonly name: string;
  readonly overloads: readonly unknown[][];
}

export interface ScannedRelation {
  readonly kind: "UNK";
  readonly name: string;
  readonly target: string;
  // UNTRUST-ALLOW-BOOLEAN: Scanner responses preserve the versioned ClassDetails wire field; replacing its boolean encoding needs coordinated server and client protocol changes.
  readonly many: boolean;
}

export interface ScannedClass {
  readonly declaration: "CLASS" | "INTERFACE";
  readonly name: string;
  readonly sourceFile: string;
  readonly modifiedAt: string;
  readonly methods: readonly ScannedMethodOverload[];
  readonly relations: readonly ScannedRelation[];
}

/** Return the source text defining a named class or interface in a requested file. */
export function getTypeCode(workFolders: readonly string[], filepath: string, typeName: string, projectName: string = ""): string | undefined {
  return getTypeCodes(workFolders, filepath, typeName, projectName)[0];
}

/** Return source text for every matching declaration across the supplied work folders. */
export function getTypeCodes(workFolders: readonly string[], filepath: string, typeName: string, projectName: string = ""): readonly string[] {
  if (filepath.split(/[\\/]/u).includes("..")) return [];
  const candidates: string[] = [];
  if (path.isAbsolute(filepath)) {
    candidates.push(path.resolve(filepath));
  } else {
    workFolders.forEach((folder: string): void => addTypeCodeCandidates(folder, filepath, projectName, candidates));
  }
  const matches: string[] = [];
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) continue;
    const source: string = fs.readFileSync(candidate, "utf8");
    const declaration: RegExp = new RegExp(`\\b(?:class|interface)\\s+${escapeRegExp(typeName)}\\b`, "u");
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
    const match: RegExpExecArray | null = declaration.exec(source);
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
    if (!match || match.index === undefined) continue;
    const openingBrace: number = source.indexOf("{", match.index);
    if (openingBrace < 0) continue;
    let depth: number = 0;
    let inString: string | undefined;
    for (let index: number = openingBrace; index < source.length; index += 1) {
      const character: string = source[index] ?? "";
      if (inString) {
        if (character === "\\" ) index += 1;
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
        else if (character === inString) inString = undefined;
        continue;
      }
      if (character === '"' || character === "'" || character === "`") { inString = character; continue; }
      if (character === "{") depth += 1;
      if (character === "}" && --depth === 0) {
        matches.push(source.slice(match.index, index + 1).trim());
        break;
      }
    }
  }
  return matches;
}

function addTypeCodeCandidates(folder: string, filepath: string, projectName: string, candidates: string[]): void {
  candidates.push(path.resolve(folder, filepath));
  if (projectName.length === 0 || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) return;
  const projectDirectories: readonly fs.Dirent[] = fs.readdirSync(folder, { withFileTypes: true });
  projectDirectories.forEach((entry: fs.Dirent): void => addProjectDirectoryCandidate(entry, folder, filepath, projectName, candidates));
}

function addProjectDirectoryCandidate(entry: fs.Dirent, folder: string, filepath: string, projectName: string, candidates: string[]): void {
  if (entry.isDirectory() && entry.name.toLowerCase() === projectName.toLowerCase()) {
    candidates.push(path.resolve(folder, entry.name, filepath));
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\[\]\\]/gu, "\\$&");
}

const IGNORED_DIRECTORIES: ReadonlySet<string> = new Set<string>([".git", ".test-ca", ".vscode", ".vscode-launch-check", ".vscode-test", "coverage", "dist", "dist-tests", "node-compile-cache", "node_modules", "test-dist"]);
const SOURCE_PATTERN: RegExp = /\.(?:[cm]?[jt]s|[jt]sx)$/u;

export function findSourceFiles(workFolders: readonly string[] | string): readonly string[] {
  const files: string[] = [];
  const folders: readonly string[] = typeof workFolders === "string" ? [workFolders] : workFolders;
  const pending: string[] = folders.map((folder: string) : string => path.resolve(folder));
  while (pending.length > 0) {
    const directory: string | undefined = pending.pop();
    if (!directory) continue;
    const entries: readonly fs.Dirent[] = fs.readdirSync(directory, { withFileTypes: true });
    entries.forEach((entry: fs.Dirent): void => collectDirectoryEntry(directory, entry, pending, files));
  }
  return files.filter((filePath: string) : unknown => SOURCE_PATTERN.test(filePath)).sort((left: string, right: string) => left.localeCompare(right));
}

function collectDirectoryEntry(directory: string, entry: fs.Dirent, pending: string[], files: string[]): void {
  const entryPath: string = path.join(directory, entry.name);
  if (entry.isDirectory() && !IGNORED_DIRECTORIES.has(entry.name) && !entry.name.startsWith('dist-')) pending.push(entryPath);
  if (entry.isFile()) files.push(entryPath);
}

export function scanForTests(workFolders: readonly string[]): TestScanResult {
  const files: readonly string[] = findSourceFiles(workFolders);
  const groupsByDirectory: Map<string, string> = new Map<string, string>();
  files.filter((filePath: string) : unknown => /\.test\.(?:[cm]?[jt]s|[jt]sx)$/u.test(filePath)).forEach((filePath: string) => {
    groupsByDirectory.set(path.dirname(filePath), path.basename(filePath).replace(/\.test\..+$/u, ""));
  });
  const cases: ScannedTestCase[] = [];
  files.filter((filePath: string): boolean => /\.case\.(?:[cm]?[jt]s|[jt]sx)$/u.test(filePath))
    .forEach((filePath: string): void => addScannedTestCase(filePath, groupsByDirectory, cases));
  const groups: readonly string[] = Array.from(new Set<string>(Array.from(groupsByDirectory.values()))).sort();
  return {
    groups,
    cases: cases.sort((left: ScannedTestCase, right: ScannedTestCase) => `${left.group}.${left.name}`.localeCompare(`${right.group}.${right.name}`)) };
}

function addScannedTestCase(filePath: string, groupsByDirectory: ReadonlyMap<string, string>, cases: ScannedTestCase[]): void {
  const source: string = fs.readFileSync(filePath, "utf8");
  const group: string = groupsByDirectory.get(path.dirname(filePath)) ?? "";
  const title: string = source.match(/title\s*:\s*["'`]([^"'`]+)["'`]/u)?.[1] ?? path.basename(filePath);
  const prompt: string = source.match(/prompt\s*:\s*["'`]([^"'`]+)["'`]/u)?.[1] ?? "";
  const name: string = path.basename(filePath).replace(/\.case\..+$/u, "");
  cases.push({
    group,
    name,
    description: title,
    prompt,
    prompts: prompt ? [{ when: "", text: prompt }] : [] });
}

export function scanForClasses(workFolders: readonly string[]): readonly ScannedClass[] {
  const results: ScannedClass[] = [];
  const rootFolder: string = path.resolve(workFolders[0] ?? ".");
  const sourceFiles: readonly string[] = findSourceFiles(workFolders);
  sourceFiles.forEach((filePath: string): void => scanClassFile(filePath, rootFolder, results));
  return results.sort((left: ScannedClass, right: ScannedClass) => left.name.localeCompare(right.name));
}

type DeclarationKindT = 'CLASS' | 'INTERFACE';

function scanClassFile(filePath: string, rootFolder: string, results: ScannedClass[]): void {
    const source: string = fs.readFileSync(filePath, "utf8");
    const declarationPattern: RegExp = /\b(class|interface)\s+([A-Za-z_$][\w$]*)/gu;
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
    let match: RegExpExecArray | null = declarationPattern.exec(source);
    while (match) {
      const declaration: DeclarationKindT = match[1] === "class" ? "CLASS" : "INTERFACE";
      const name: string = match[2] ?? "";
      const methods: { name: string; overloads: readonly unknown[][] }[] = [];
      const body: string = source.slice(match.index);
      const methodPattern: RegExp = /\b([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*[{;]/gu;
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
      let methodMatch: RegExpExecArray | null = methodPattern.exec(body);
      while (methodMatch) {
        const methodName: string = methodMatch[1] ?? "";
        if (methodName !== "if" && methodName !== "for" && methodName !== "while") methods.push({ name: methodName, overloads: [[]] });
        methodMatch = methodPattern.exec(body);
      }
      results.push({
        declaration,
        name,
        sourceFile: path.relative(rootFolder, filePath).split(path.sep).join("/"),
        modifiedAt: fs.statSync(filePath).mtime.toISOString(),
        methods,
        relations: [] });
      match = declarationPattern.exec(source);
    }
}
