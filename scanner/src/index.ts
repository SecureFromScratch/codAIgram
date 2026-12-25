import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { parseClassDetails, parseCodingIdentifier, vv_ClassDetailsBase, vv_ClassMember, vv_ClassRelation, type ClassDetailsT, type ClassMemberArgumentT, type ClassMemberNameT, type ClassMemberT, type ClassRelationT, type ClassStateT, type ClassUsageT, type CompositeTypeValueT } from '@codaigram/shared/class-types';
import { JsonMap, type VVInfer } from '@untrust/vv/zod';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import { StringLiteral, TypeExpression } from '@codaigram/shared/class-types';
import { FileName, Filepath, type ComponentNameT } from '@codaigram/shared/file-and-path';
import { IsoDateTime } from '@codaigram/shared/iso-date-time';
import type { ScannedClassDeclarationT, ScannedClassT } from '@codaigram/shared/model/class';
import type { PromptHistoryEntry, ScannedTestCase as TestCaseT, WorkspaceRelativeFile, TestTypeT, TestScanResult as ScanResultT } from '@codaigram/shared/model/test';
import { findSourceFiles } from '@codaigram/scan-shared';
import { formatFailure, initializeLog, log, logAndThrow, loggedFetch } from './scanner_utils.js';
import { FILE_TYPE_CLASS, FILE_TYPE_TEST, parseScannerArguments, type CliArguments, type SlowtraceModeT } from './cli-arguments.js';

const CASE_FILE_PATTERN: RegExp = /\.case\.(?:[cm]?[jt]s|[jt]sx)$/u;
const SOURCE_FILE_PATTERN: RegExp = /\.(?:[cm]?[jt]s|[jt]sx)$/u;
const IGNORED_DIRECTORY_NAMES: ReadonlySet<string> = new Set<string>(['.git', 'coverage', 'dist', 'dist-tests', 'dist-types', 'node_modules', 'test-dist']);

interface ScanField {
  arg: string;
  t: CompositeTypeInputT;
}
interface CompositeTypeObjectInput { readonly [key: string]: CompositeTypeInputT; }
type CompositeTypeInputT = string | readonly string[] | CompositeTypeObjectInput;
interface ScannedClassMemberInput {
  readonly name: string;
  readonly overloads: readonly { readonly args: readonly ScanField[] }[];
}
interface ScannedClassRelationInput {
  readonly kind: 'OWNS' | 'REF' | 'UNK';
  readonly name: string;
  readonly member?: string;
  readonly target: string;
  // UNTRUST-ALLOW-BOOLEAN: Class relation multiplicity is fixed by the public ClassDetails wire schema as a boolean; replacing it with a domain enum requires coordinated protocol migration across server, client, storage, and persisted inventories.
  readonly many: boolean;
}
type ScanUsageT = ClassUsageT | '';

interface ScannerConfig {
  readonly ignoredTypeFields: ReadonlySet<string>;
}

const findFiles: (workFolders: readonly string[] | string) => readonly string[] = findSourceFiles;

function nameWithoutSuffix(filePath: string, suffixPattern: RegExp): string {
  const fileName: string = path.basename(filePath);
  return fileName.replace(suffixPattern, '');
}

function propertyInitializer(objectLiteral: ts.ObjectLiteralExpression, name: string): ts.Expression | undefined {
  for (let index: number = 0; index < objectLiteral.properties.length; index += 1) {
    const property: ts.ObjectLiteralElementLike = objectLiteral.properties.at(index)!;
    if (!ts.isPropertyAssignment(property)) continue;
    const propertyName: string = ts.isIdentifier(property.name) || ts.isStringLiteral(property.name) ? property.name.text : '';
    if (propertyName === name) return property.initializer;
  }
  // UNTRUST-ALLOW-NULLISH: TypeScript represents a missing object member as undefined; this boundary returns the absence to the caller, which validates the required metadata.
  return undefined;
}

function stringValue(expression: ts.Expression | undefined, fieldName: string, filePath: string): string {
  if (expression && (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression))) return expression.text;
  return logAndThrow(new Error(`Test case ${filePath} must define TEST_CASE_METADATA.${fieldName} as a string literal.`));
}

function readPromptHistory(prompt: ts.ObjectLiteralExpression, casePath: string): PromptHistoryEntry[] {
  const history: ts.Expression | undefined = propertyInitializer(prompt, 'history');
  if (!history) return [];
  if (!ts.isArrayLiteralExpression(history)) return logAndThrow(new Error(`Test case ${casePath} must define prompt.history as an array.`));
  const prompts: PromptHistoryEntry[] = [];
  for (const entry of history.elements) prompts.push(parsePromptHistoryEntry(entry, casePath));
  return prompts;
}

function parsePromptHistoryEntry(entry: ts.Expression, casePath: string): PromptHistoryEntry {
  if (!ts.isObjectLiteralExpression(entry)) return logAndThrow(new Error(`Test case ${casePath} contains an invalid prompt history entry.`));
  const when: string = stringValue(propertyInitializer(entry, 'when'), 'prompt.history.when', casePath);
  const text: string = stringValue(propertyInitializer(entry, 'text'), 'prompt.history.text', casePath);
  if (!when.trim() || !text.trim()) return logAndThrow(new Error(`Test case ${casePath} contains an empty prompt history entry.`));
  return { when, text };
}

function testCaseMetadata(sourceFile: ts.SourceFile): ts.ObjectLiteralExpression | undefined {
  for (let statementIndex: number = 0; statementIndex < sourceFile.statements.length; statementIndex += 1) {
    const statement: ts.Statement = sourceFile.statements.at(statementIndex)!;
    if (!ts.isVariableStatement(statement)) continue;
    for (let declarationIndex: number = 0; declarationIndex < statement.declarationList.declarations.length; declarationIndex += 1) {
      const declaration: ts.VariableDeclaration = statement.declarationList.declarations.at(declarationIndex)!;
      if (!ts.isIdentifier(declaration.name) || declaration.name.text !== 'TEST_CASE_METADATA' || !declaration.initializer || !ts.isObjectLiteralExpression(declaration.initializer)) continue;
      return declaration.initializer;
    }
  }
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  return undefined;
}

function metadataTitle(metadata: ts.ObjectLiteralExpression | undefined): string | undefined {
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  if (!metadata) return undefined;
  const title: ts.Expression | undefined = propertyInitializer(metadata, 'title');
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  if (!title || !ts.isStringLiteral(title) && !ts.isNoSubstitutionTemplateLiteral(title)) return undefined;
  return title.text;
}

function readTestMetadata(sourceFile: ts.SourceFile, fallbackDescription: string): Pick<TestCaseT, 'description' | 'prompt' | 'prompts' | 'testType'> {
  const metadata: ts.ObjectLiteralExpression | undefined = testCaseMetadata(sourceFile);
  const descriptionText: string = (metadataTitle(metadata) ?? fallbackDescription).replace(/[^\x20-\x7e]/gu, ' ').trim().slice(0, 1000);
  const description: string = descriptionText || 'Automated test';
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  const promptExpression: ts.Expression | undefined = metadata ? propertyInitializer(metadata, 'prompt') : undefined;
  let prompts: PromptHistoryEntry[] = [];
  if (promptExpression) {
    if (!ts.isObjectLiteralExpression(promptExpression)) return logAndThrow(new Error(`Test metadata in ${sourceFile.fileName} must define prompt as an object.`));
    const availability: ts.Expression | undefined = propertyInitializer(promptExpression, 'availability');
    if (availability && (!ts.isStringLiteral(availability) || availability.text !== 'available' && availability.text !== 'unavailable')) {
      return logAndThrow(new Error(`Test metadata in ${sourceFile.fileName} has invalid prompt availability.`));
    }
    prompts = readPromptHistory(promptExpression, sourceFile.fileName);
  }
  const testTypeExpression: ts.Expression | undefined = metadata ? propertyInitializer(metadata, 'testType') : undefined;
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  if (testTypeExpression !== undefined && (!ts.isStringLiteral(testTypeExpression) || !['webapi', 'internalApi', 'playwright', 'vscodeApiMock', 'vscodeHostIntegration'].includes(testTypeExpression.text))) {
    return logAndThrow(new Error(`Test metadata in ${sourceFile.fileName} has an invalid testType; expected webapi, internalApi, playwright, vscodeApiMock, or vscodeHostIntegration.`));
  }
  return {
    description,
    prompt: prompts.at(-1)?.text ?? '',
    prompts,
    ...(testTypeExpression && ts.isStringLiteral(testTypeExpression) ? { testType: testTypeExpression.text as TestTypeT } : {}),
  };
}

interface TestFlowCall {
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  readonly module: string | null;
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  readonly classOrInterface: string | null;
  // UNTRUST-ALLOW-NULLISH: Calls without a receiver have no object expression to name, so null is required by the flow contract to represent that absence explicitly.
  readonly object: string | null | TestFlowNodeT;
  // UNTRUST-ALLOW-BOOLEAN: The generated flow document and existing bridge readers define singleton as a JSON boolean; changing its encoding needs a versioned flow-schema migration.
  readonly singleton: boolean;
  readonly calltype: TestFlowCallTypeT;
  readonly call: string;
  readonly assignedTo?: string;
  readonly line: number;
  readonly parameters: readonly TestFlowParameter[];
  readonly 'return-type': string;
  readonly recursiveCall?: readonly string[];
}
interface TestFlowProperty {
  // UNTRUST-ALLOW-NULLISH: A property-access node has no module identity because it describes a value expression rather than a declaration owned by an imported module.
  readonly module: null;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  // UNTRUST-ALLOW-NULLISH: A property-access node has no class or interface receiver metadata; the receiver expression is represented in its object field instead.
  readonly classOrInterface: null;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  readonly object: string | TestFlowNodeT;
  readonly singleton: false;
  readonly calltype: 'prop';
  // UNTRUST-ALLOW-NULLISH: Property-access nodes are distinct from calls in the persisted flow format, so this field must be null when no call name exists.
  readonly call: null;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  readonly property: string;
  readonly line: number;
  readonly parameters: readonly [];
  readonly 'return-type': string;
}
type TestFlowNodeT = TestFlowCall | TestFlowProperty;
type TestFlowCallTypeT = 'static' | 'this' | 'object' | 'module' | 'indirect' | 'function';

interface TestFlowParameter {
  readonly name: string;
  readonly type: string;
  // UNTRUST-ALLOW-NULLISH: The generated JSON flow must preserve a literal null argument as null, while nested calls and primitive values share this field.
  readonly value: TestFlowParameterValueT;
}
type TestFlowParameterValueT = string | TestFlowNodeT;
interface TestFlow {
  readonly testname: string;
  // UNTRUST-ALLOW-NULLISH: The flow schema requires testType and uses JSON null to explicitly mark tests whose source metadata did not classify them, preserving a stable field shape for existing consumers.
  readonly testType: TestTypeT | null;
  readonly calls: readonly TestFlowCall[];
}
interface TestFunction {
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  readonly key: ts.Node;
  readonly declaration: ts.FunctionLikeDeclaration;
}
interface ActiveTestFunction {
  readonly key: ts.Node;
  readonly route: readonly string[];
}
function testCallTitle(call: ts.CallExpression, metadata: ts.ObjectLiteralExpression | undefined, fallback: string): string {
  const argument: ts.Expression | undefined = call.arguments.at(0);
  if (argument && (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))) return argument.text;
  return metadataTitle(metadata) ?? fallback;
}

function fileTestGroup(filePath: string): string {
  const testDirectory: string = path.basename(path.dirname(filePath)) === 'cases' ? path.dirname(path.dirname(filePath)) : '';
  let groupTestFile: string = '';
  if (testDirectory) {
    for (const fileName of fs.readdirSync(testDirectory)) {
      if (/\.test\.(?:[cm]?[jt]sx?)$/u.test(fileName)) {
        groupTestFile = fileName;
        break;
      }
    }
  }
  if (groupTestFile) return nameWithoutSuffix(groupTestFile, /\.(?:[cm]?[jt]sx?)$/u).replace(/\.test$/u, '');
  const stem: string = path.basename(filePath).replace(/\.(?:[cm]?[jt]sx?)$/u, '').replace(/\.(?:case|test)$/u, '');
  const sanitizedStem: string = stem.replace(/[^A-Za-z0-9_-]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 94);
  const group: string = /^[A-Za-z]/u.test(sanitizedStem) ? sanitizedStem : `file-${sanitizedStem}`;
  return group === 'file-' ? 'ungrouped' : group;
}

function testIdentityName(title: string, fallback: string): string {
  const name: string = title.trim().replace(/[^A-Za-z0-9_.-]+/gu, '-').replace(/^[^A-Za-z0-9]+/u, '').slice(0, 200).replace(/[._-]+$/u, '');
  return name || fallback;
}

function testCallsInFile(sourceFile: ts.SourceFile): ts.CallExpression[] {
  const calls: ts.CallExpression[] = [];
  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node)) {
      const callback: ts.Expression | undefined = node.arguments.at(1);
      const isTestFunction: boolean = ts.isIdentifier(node.expression) && (node.expression.text === 'test' || node.expression.text === 'it');
      if (isTestFunction && callback && (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))) {
        calls.push(node);
        return;
      }
    }
    node.forEachChild(visit);
  }
  visit(sourceFile);
  return calls;
}

function callName(expression: ts.Expression): string {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
  if (ts.isElementAccessExpression(expression)) return expression.argumentExpression?.getText() ?? expression.getText();
  return expression.getText();
}

function isAssertionFailureCall(callExpression: ts.CallExpression): boolean {
  const expression: ts.Expression = callExpression.expression;
  return ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === 'assert' &&
    expression.name.text === 'fail';
}

function sourceArgumentValue(argument: ts.Expression, checker: ts.TypeChecker): string {
  if (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument) || ts.isNumericLiteral(argument) || argument.kind === ts.SyntaxKind.TrueKeyword || argument.kind === ts.SyntaxKind.FalseKeyword || argument.kind === ts.SyntaxKind.NullKeyword)
    return argument.getText();
  if (ts.isIdentifier(argument)) {
    let symbol: ts.Symbol | undefined = checker.getSymbolAtLocation(argument);
    if (symbol && (symbol.flags & ts.SymbolFlags.Alias) !== 0) symbol = checker.getAliasedSymbol(symbol);
    const declaration: ts.VariableDeclaration | undefined = symbol?.declarations?.find(ts.isVariableDeclaration);
    if (symbol && declaration?.initializer && declaration.parent && ts.isVariableDeclarationList(declaration.parent) && (declaration.parent.flags & ts.NodeFlags.Const) !== 0 && (ts.isArrayLiteralExpression(declaration.initializer) || ts.isObjectLiteralExpression(declaration.initializer)) && !isMutatedCollection(symbol, declaration.getSourceFile(), checker))
      return declaration.initializer.getText();
  }
  return argument.getText();
}

function isMutatedCollection(symbol: ts.Symbol, sourceFile: ts.SourceFile, checker: ts.TypeChecker): boolean {
  const mutatingMethods: ReadonlySet<string> = new Set(['copyWithin', 'fill', 'pop', 'push', 'reverse', 'shift', 'sort', 'splice', 'unshift']);
  let isMutated: boolean = false;
  function visit(node: ts.Node): void {
    if (isMutated) return;
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && mutatingMethods.has(node.expression.name.text)) {
      const receiverSymbol: ts.Symbol | undefined = checker.getSymbolAtLocation(node.expression.expression);
      if (receiverSymbol === symbol) {
        isMutated = true;
        return;
      }
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
      let target: ts.Expression = node.left;
      while (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)) target = target.expression;
      if (ts.isIdentifier(target) && checker.getSymbolAtLocation(target) === symbol) {
        isMutated = true;
        return;
      }
    }
    node.forEachChild(visit);
  }
  visit(sourceFile);
  return isMutated;
}

function rootIdentifier(expression: ts.Expression): ts.Identifier | undefined {
  let current: ts.Expression = expression;
  while (ts.isPropertyAccessExpression(current) || ts.isElementAccessExpression(current)) current = current.expression;
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  return ts.isIdentifier(current) ? current : undefined;
}

function importDeclarationFor(symbol: ts.Symbol | undefined, checker: ts.TypeChecker): ts.ImportDeclaration | undefined {
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  if (!symbol) return undefined;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  const candidates: ts.Symbol[] = [symbol];
  if ((symbol.flags & ts.SymbolFlags.Alias) !== 0) candidates.push(checker.getAliasedSymbol(symbol));
  for (const candidate of candidates) {
    for (const declaration of candidate.declarations ?? []) {
      let current: ts.Node | undefined = declaration;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
      while (current && !ts.isImportDeclaration(current)) current = current.parent;
      if (current && ts.isImportDeclaration(current)) return current;
    }
  }
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  return undefined;
}

function moduleNameForDeclaration(declaration: ts.Declaration | undefined): string | undefined {
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  if (!declaration) return undefined;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  const normalizedPath: string = declaration.getSourceFile().fileName.replaceAll('\\', '/');
  const packageMarker: string = '/node_modules/';
  const packageStart: number = normalizedPath.lastIndexOf(packageMarker);
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  if (packageStart < 0) return undefined;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  const packagePath: string = normalizedPath.slice(packageStart + packageMarker.length);
  const segments: string[] = packagePath.split('/');
  return segments[0]?.startsWith('@') ? `${segments[0]}/${segments[1] ?? ''}` : segments[0];
}

// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
function callMetadata(callExpression: ts.CallExpression, checker: ts.TypeChecker): Omit<TestFlowCall, 'recursiveCall'> {
  const signature: ts.Signature | undefined = checker.getResolvedSignature(callExpression);
  const signatureDeclaration: ts.SignatureDeclaration | undefined = signature?.getDeclaration();
  const expression: ts.Expression = callExpression.expression;
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  const propertyAccess: ts.PropertyAccessExpression | undefined = ts.isPropertyAccessExpression(expression) ? expression : undefined;
  const receiver: ts.Expression | undefined = propertyAccess?.expression;
  // UNTRUST-ALLOW-NULLISH: Direct calls have no receiver expression; receiver-based calls retain their exact source expression as object metadata for display and analysis.
  const object: string | null = receiver ? receiver.getText() : null;
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  const receiverSymbol: ts.Symbol | undefined = receiver ? checker.getSymbolAtLocation(receiver) : undefined;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  const receiverImport: ts.ImportDeclaration | undefined = importDeclarationFor(receiverSymbol, checker);
  const callSymbol: ts.Symbol | undefined = propertyAccess ? checker.getSymbolAtLocation(propertyAccess.name) : checker.getSymbolAtLocation(expression);
  const callImport: ts.ImportDeclaration | undefined = importDeclarationFor(callSymbol, checker);
// UNTRUST-ALLOW-NULLISH: This null sentinel marks unavailable or inapplicable metadata in the parsed model, preserving the distinction between absent data and a valid value that happens to be empty.
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  const selectedImport: ts.ImportDeclaration | undefined = receiverImport ?? callImport;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  const moduleSpecifier: ts.Expression | undefined = selectedImport?.moduleSpecifier;
  // UNTRUST-ALLOW-NULLISH: The flow contract uses null when no imported module can be identified, so downstream consumers can distinguish absence from an actual module name.
  const callModule: string | null = moduleSpecifier && ts.isStringLiteral(moduleSpecifier)
    ? moduleSpecifier.text
    // UNTRUST-ALLOW-NULLISH: A call without a string module specifier is serialized with null so downstream flow consumers can distinguish it from a resolved module identity.
    : null;
  // UNTRUST-ALLOW-NULLISH: Calls without an attributable module are serialized with null so consumers can distinguish missing module identity from a source string.
  let module: string | null = null;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  if (callName(expression) === 'expect' && callModule === 'vitest') module = '@vitest/expect';
  else {
    const callImportSpecifier: ts.Expression | undefined = (receiverImport ?? callImport)?.moduleSpecifier;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    if (callImportSpecifier && ts.isStringLiteral(callImportSpecifier)) module = callImportSpecifier.text;
    else {
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
      const declaredModule: string | undefined = moduleNameForDeclaration(signatureDeclaration);
      if (declaredModule) module = declaredModule;
    }
  }
  const moduleReceiver: boolean = Boolean(receiverImport && receiver && rootIdentifier(receiver) === receiver);
  const staticCall: boolean = Boolean(signatureDeclaration && ts.canHaveModifiers(signatureDeclaration) && ts.getModifiers(signatureDeclaration)?.some((modifier: ts.Modifier) : unknown => modifier.kind === ts.SyntaxKind.StaticKeyword));
  const receiverIsThis: boolean = receiver?.kind === ts.SyntaxKind.ThisKeyword;
  const indirectNames: ReadonlySet<string> = new Set(['assign', 'deepEqual', 'deepStrictEqual', 'defineProperties', 'defineProperty', 'entries', 'equal', 'freeze', 'getPrototypeOf', 'keys', 'notDeepEqual', 'notDeepStrictEqual', 'notEqual', 'notStrictEqual', 'preventExtensions', 'seal', 'setPrototypeOf', 'strictEqual', 'values']);
  const call: string = callName(expression);
  let calltype: TestFlowCallTypeT = 'function';
  const firstArgument: ts.Expression | undefined = callExpression.arguments.at(0);
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  const indirectCall: boolean = indirectNames.has(call) && firstArgument !== undefined && Boolean(checker.getTypeAtLocation(firstArgument).flags & (ts.TypeFlags.Object | ts.TypeFlags.NonPrimitive));
  if (indirectCall) calltype = 'indirect';
  else if (receiverIsThis) calltype = 'this';
  else if (staticCall) calltype = 'static';
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  else if (moduleReceiver || (!receiver && callImport !== undefined)) calltype = 'module';
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  else if (receiver) calltype = 'object';
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  // UNTRUST-ALLOW-NULLISH: A call can target a module function or unresolved declaration with no owning class; null records that absence in the flow format.
  let classOrInterface: string | null = null;
  const declarationParent: ts.Node | undefined = signatureDeclaration?.parent;
// UNTRUST-ALLOW-NULLISH: This null sentinel marks unavailable or inapplicable metadata in the parsed model, preserving the distinction between absent data and a valid value that happens to be empty.
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  if (declarationParent && (ts.isClassDeclaration(declarationParent) || ts.isInterfaceDeclaration(declarationParent))) classOrInterface = declarationParent.name?.text ?? null;
  if (!classOrInterface && receiver && !moduleReceiver) {
    const receiverType: ts.Type = checker.getTypeAtLocation(receiver);
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    const typeSymbol: ts.Symbol | undefined = receiverType.aliasSymbol ?? receiverType.getSymbol();
    const declarations: readonly ts.Declaration[] = typeSymbol?.declarations ?? [];
    const classDeclaration: ts.Declaration | undefined = declarations.find((declaration: ts.Declaration) : boolean => ts.isClassDeclaration(declaration) || ts.isInterfaceDeclaration(declaration));
// UNTRUST-ALLOW-NULLISH: This null sentinel marks unavailable or inapplicable metadata in the parsed model, preserving the distinction between absent data and a valid value that happens to be empty.
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
    if (classDeclaration && (ts.isClassDeclaration(classDeclaration) || ts.isInterfaceDeclaration(classDeclaration))) classOrInterface = classDeclaration.name?.text ?? null;
  }
  if (callName(expression) === 'expect') classOrInterface = 'Assertion';
  const importClause: ts.ImportClause | undefined = receiverImport?.importClause ?? callImport?.importClause;
  const singleton: boolean = moduleReceiver || Boolean(importClause?.name) || Boolean(importClause?.namedBindings && ts.isNamespaceImport(importClause.namedBindings));
  const parameters: TestFlowParameter[] = [];
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  const signatureParameters: readonly ts.Symbol[] = signature?.getParameters() ?? [];
  for (const [argumentIndex, argument] of callExpression.arguments.entries()) {
    const parameter: ts.Symbol | undefined = signatureParameters.at(argumentIndex);
    const declaration: ts.Declaration | undefined = parameter?.valueDeclaration ?? parameter?.declarations?.[0];
    const actualArgumentType: ts.Type = checker.getBaseTypeOfLiteralType(checker.getTypeAtLocation(argument));
    // UNTRUST-ALLOW-NULLISH: Some library calls have no signature parameter for extra arguments; only declared rest parameters should change the inferred argument type.
    const isRestParameter: boolean = declaration !== undefined && ts.isParameter(declaration) && declaration.dotDotDotToken !== undefined;
    // UNTRUST-ALLOW-NULLISH: TypeScript may not expose a declaration for an argument, so its type is inferred from the actual expression instead.
    let declaredArgumentType: ts.Type | undefined;
    if (parameter && declaration) declaredArgumentType = checker.getTypeAtLocation(declaration);
    const argumentType: ts.Type = declaredArgumentType && !isRestParameter && (declaredArgumentType.flags & ts.TypeFlags.TypeParameter) === 0
      ? declaredArgumentType
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
      : actualArgumentType;
    parameters.push({
      name: parameter?.getName() ?? `argument${argumentIndex + 1}`,
      type: checker.typeToString(argumentType, declaration ?? argument),
      value: sourceArgumentValue(argument, checker),
    });
  }
  const returnType: string = signature ? checker.typeToString(checker.getReturnTypeOfSignature(signature), callExpression) : 'unknown';
  const assignedTo: string | undefined = assignedVariableName(callExpression);
  return {
    module,
    classOrInterface,
    object,
    singleton,
    calltype,
    call,
    ...(assignedTo ? { assignedTo } : {}),
    line: callExpression.getSourceFile().getLineAndCharacterOfPosition(callExpression.getStart()).line + 1,
    parameters,
    'return-type': returnType,
  };
}

function assignedVariableName(callExpression: ts.CallExpression): string | undefined {
  let expression: ts.Expression = callExpression;
  while (ts.isAwaitExpression(expression.parent) || ts.isParenthesizedExpression(expression.parent) || ts.isAsExpression(expression.parent) || ts.isTypeAssertionExpression(expression.parent) || ts.isNonNullExpression(expression.parent))
    expression = expression.parent;
  const parent: ts.Node = expression.parent;
  if (ts.isVariableDeclaration(parent) && parent.initializer === expression && ts.isIdentifier(parent.name)) return parent.name.text;
  if (ts.isBinaryExpression(parent) && parent.right === expression && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken)
    return parent.left.getText();
  // UNTRUST-ALLOW-NULLISH: A call expression may have no variable or assignment target; undefined represents that absence in the optional assignedTo flow-node field without inventing a name.
  return undefined;
}

function testFunctionTarget(call: ts.CallExpression, checker: ts.TypeChecker): TestFunction | undefined {
  let symbolLocation: ts.Node = call.expression;
  if (ts.isPropertyAccessExpression(symbolLocation)) symbolLocation = symbolLocation.name;
// UNTRUST-ALLOW-NULLISH: This null sentinel marks unavailable or inapplicable metadata in the parsed model, preserving the distinction between absent data and a valid value that happens to be empty.
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  if (!ts.isIdentifier(symbolLocation)) return undefined;
  let symbol: ts.Symbol | undefined = checker.getSymbolAtLocation(symbolLocation);
  if (symbol && (symbol.flags & ts.SymbolFlags.Alias) !== 0) symbol = checker.getAliasedSymbol(symbol);
  const declarations: readonly ts.Declaration[] = symbol?.declarations ?? [];
  for (let declarationIndex: number = 0; declarationIndex < declarations.length; declarationIndex += 1) {
    const declaration: ts.Declaration = declarations[declarationIndex]!;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    if (ts.isFunctionDeclaration(declaration) || ts.isMethodDeclaration(declaration) || ts.isFunctionExpression(declaration) || ts.isArrowFunction(declaration)) {
      return { key: declaration, declaration };
    }
    if (ts.isVariableDeclaration(declaration) && declaration.initializer && (ts.isFunctionExpression(declaration.initializer) || ts.isArrowFunction(declaration.initializer))) {
      return { key: declaration, declaration: declaration.initializer };
    }
  }
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  return undefined;
}

function testFlowCalls(node: ts.Node, checker: ts.TypeChecker, activeFunctions: readonly ActiveTestFunction[], route: readonly string[]): TestFlowCall[] {
  if (ts.isCallExpression(node)) return isAssertionFailureCall(node) ? [] : [buildTestFlowCall(node, checker, activeFunctions, route)];
  const calls: TestFlowCall[] = [];
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  function visit(current: ts.Node): void {
    if (ts.isFunctionLike(current) && current !== node) return;
    if (ts.isCallExpression(current)) {
      if (!isAssertionFailureCall(current)) calls.push(buildTestFlowCall(current, checker, activeFunctions, route));
      return;
    }
    current.forEachChild(visit);
  }
  node.forEachChild(visit);
  return calls;
}

function recursiveTestFlowCall(metadata: Omit<TestFlowCall, 'recursiveCall'>, route: readonly string[]): TestFlowCall {
  return {
    module: metadata.module,
    classOrInterface: metadata.classOrInterface,
    object: metadata.object,
    singleton: metadata.singleton,
    calltype: metadata.calltype,
    call: metadata.call,
    ...(metadata.assignedTo ? { assignedTo: metadata.assignedTo } : {}),
    line: metadata.line,
    parameters: metadata.parameters,
    'return-type': metadata['return-type'],
    recursiveCall: route,
  };
}

function buildTestFlowCall(callExpression: ts.CallExpression, checker: ts.TypeChecker, activeFunctions: readonly ActiveTestFunction[], parentRoute: readonly string[]): TestFlowCall {
  const name: string = callName(callExpression.expression);
  const metadata: Omit<TestFlowCall, 'recursiveCall'> = callMetadata(callExpression, checker);
  const callRoute: readonly string[] = [...parentRoute, name];
  const target: TestFunction | undefined = testFunctionTarget(callExpression, checker);
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  const activeTarget: ActiveTestFunction | undefined = target ? activeFunctions.find((item: ActiveTestFunction) : unknown => item.key === target.key) : undefined;
  if (activeTarget) return recursiveTestFlowCall(metadata, activeTarget.route);

  // UNTRUST-ALLOW-NULLISH: Direct calls have no receiver expression; only chained calls replace the source receiver text with nested call metadata.
  let object: string | null | TestFlowNodeT = metadata.object;
  if (ts.isPropertyAccessExpression(callExpression.expression)) {
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    const receiver: ts.Expression = callExpression.expression.expression;
    if (ts.isCallExpression(receiver) || ts.isPropertyAccessExpression(receiver))
      object = buildTestFlowExpression(receiver, checker, activeFunctions, callRoute);
  }
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.

  const nextActive: readonly ActiveTestFunction[] = target
    ? [...activeFunctions, { key: target.key, route: callRoute }]
    : activeFunctions;
  const parameters: TestFlowParameter[] = [];
  for (const [index, argument] of callExpression.arguments.entries()) {
    const parameter: TestFlowParameter | undefined = metadata.parameters.at(index);
    if (!parameter) return logAndThrow(new Error(`Missing flow metadata for argument ${index + 1} of ${name}.`));
    parameters.push(buildTestFlowParameter(argument, parameter, checker, activeFunctions, nextActive, callRoute));
  }
  return {
    module: metadata.module,
    classOrInterface: metadata.classOrInterface,
    object,
    singleton: metadata.singleton,
    calltype: metadata.calltype,
    call: metadata.call,
    ...(metadata.assignedTo ? { assignedTo: metadata.assignedTo } : {}),
    line: metadata.line,
    parameters,
    'return-type': metadata['return-type']
  };
}

function buildTestFlowParameter(argument: ts.Expression, parameter: TestFlowParameter, checker: ts.TypeChecker, activeFunctions: readonly ActiveTestFunction[], nextActive: readonly ActiveTestFunction[], callRoute: readonly string[]): TestFlowParameter {
  const nestedFunctions: boolean = ts.isArrowFunction(argument) || ts.isFunctionExpression(argument);
  const callContext: readonly ActiveTestFunction[] = nestedFunctions ? nextActive : activeFunctions;
  const argumentRepresentation: TestFlowParameterValueT = ts.isCallExpression(argument) || ts.isPropertyAccessExpression(argument)
    ? buildTestFlowExpression(argument, checker, callContext, callRoute)
    : sourceArgumentValue(argument, checker);
  return {
    name: parameter.name,
    type: parameter.type,
    value: argumentRepresentation,
  };
}

function buildTestFlowExpression(expression: ts.CallExpression | ts.PropertyAccessExpression, checker: ts.TypeChecker, activeFunctions: readonly ActiveTestFunction[], route: readonly string[]): TestFlowNodeT {
  if (ts.isCallExpression(expression)) return buildTestFlowCall(expression, checker, activeFunctions, route);
  const receiver: ts.Expression = expression.expression;
  const object: string | TestFlowNodeT = ts.isCallExpression(receiver) || ts.isPropertyAccessExpression(receiver)
    ? buildTestFlowExpression(receiver, checker, activeFunctions, route)
    : receiver.getText();
  return {
    // UNTRUST-ALLOW-NULLISH: Property nodes represent source expressions and have no declaring module; null is the protocol's explicit marker for that unavailable identity.
    module: null,
    // UNTRUST-ALLOW-NULLISH: Property nodes preserve their receiver under object instead of inventing a class or interface declaration for an arbitrary expression.
    classOrInterface: null,
    object,
    singleton: false,
    calltype: 'prop',
// UNTRUST-ALLOW-NULLISH: This null sentinel marks unavailable or inapplicable metadata in the parsed model, preserving the distinction between absent data and a valid value that happens to be empty.
    // UNTRUST-ALLOW-NULLISH: A property node is not a function call, so the persisted flow schema requires null to identify that no call name exists for this expression.
    call: null,
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    property: expression.name.text,
    line: expression.getSourceFile().getLineAndCharacterOfPosition(expression.getStart()).line + 1,
    parameters: [],
    'return-type': checker.typeToString(checker.getTypeAtLocation(expression), expression),
  };
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
}

function testFlowForCall(sourceFile: ts.SourceFile, title: string, testType: TestTypeT | undefined, call: ts.CallExpression, program: ts.Program): TestFlow {
  const checker: ts.TypeChecker = program.getTypeChecker();
  const calls: TestFlowCall[] = [];
  const callback: ts.Expression | undefined = call.arguments.at(1);
  if (!callback || !ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback)) return logAndThrow(new Error(`Scanner test ${sourceFile.fileName} does not contain a supported test callback.`));
  calls.push(...testFlowCalls(callback, checker, [], []));
  // UNTRUST-ALLOW-NULLISH: The flow schema represents uncategorized tests with JSON null rather than omitting the required testType field, keeping generated flow files consistent for consumers.
  const flowTestType: TestTypeT | null = testType ?? null;
  return { testname: title, testType: flowTestType, calls };
}

function writeTestFlow(flowPath: string, flow: TestFlow): void {
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  fs.writeFileSync(flowPath, `${JSON.stringify(flow, null, 2)}\n`, 'utf8');
  log('INFO', `TEST FLOW ${path.relative(process.cwd(), flowPath)}`);
}

function scanTests(rootPath: string): ScanResultT {
  const files: readonly string[] = findFiles(rootPath);
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  const cases: TestCaseT[] = [];
  const groups: Set<string> = new Set<string>();
  const program: ts.Program = ts.createProgram({
    rootNames: files,
    options: {
      allowJs: true,
      checkJs: false,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      target: ts.ScriptTarget.ESNext
    }
  });
  for (let fileIndex: number = 0; fileIndex < files.length; fileIndex += 1) {
    const testFile: string = files[fileIndex]!;
    const testSourceFile: ts.SourceFile | undefined = program.getSourceFile(testFile);
    if (!testSourceFile) continue;
    const testCalls: ts.CallExpression[] = testCallsInFile(testSourceFile);
    if (testCalls.length === 0) continue;
    const groupName: string = fileTestGroup(testFile);
    const metadataObject: ts.ObjectLiteralExpression | undefined = testCaseMetadata(testSourceFile);
    if (!groups.has(groupName)) log('INFO', `TEST GROUP ${groupName}`);
    groups.add(groupName);
    const caseFileName: string = nameWithoutSuffix(testFile, CASE_FILE_PATTERN);
    for (let testIndex: number = 0; testIndex < testCalls.length; testIndex += 1) {
      const testCall: ts.CallExpression = testCalls[testIndex]!;
      const fallbackName: string = CASE_FILE_PATTERN.test(testFile) ? caseFileName : `test-${testIndex + 1}`;
      const title: string = testCallTitle(testCall, metadataObject, fallbackName);
      const testName: string = CASE_FILE_PATTERN.test(testFile) && testCalls.length === 1 ? caseFileName : testIdentityName(title, fallbackName);
      const metadata: Pick<TestCaseT, 'description' | 'prompt' | 'prompts' | 'testType'> = readTestMetadata(testSourceFile, title || testName);
      const flowSuffix: string = testCalls.length === 1 ? '.flow.json' : `.${testIndex + 1}.flow.json`;
      const flowAbsolutePath: string = testFile.replace(SOURCE_FILE_PATTERN, flowSuffix);
      writeTestFlow(flowAbsolutePath, testFlowForCall(testSourceFile, title, metadata.testType, testCall, program));
      const flowFilePath: string = path.relative(rootPath, flowAbsolutePath).split(path.sep).join('/');
      const flowFile: WorkspaceRelativeFile = {
        workspaceFolder: path.basename(rootPath),
        path: flowFilePath,
      };
      const sourceLocation: WorkspaceRelativeFile = {
        workspaceFolder: path.basename(rootPath),
        path: path.relative(rootPath, testFile).split(path.sep).join('/'),
      };
      const modifiedAt: string = fs.statSync(testFile).mtime.toISOString();
      cases.push({
        group: groupName,
        name: testName,
        description: metadata.description,
        prompt: metadata.prompt,
        prompts: metadata.prompts,
        ...(metadata.testType ? { testType: metadata.testType } : {}),
        sourceFile: sourceLocation,
        modifiedAt,
        flowFile,
      });
      log('INFO', `TEST CASE ${groupName}.${testName} ${JSON.stringify({
        description: metadata.description,
        prompts: metadata.prompts,
      })}`);
    }
  }
  return {
    groups: Array.from(groups).sort((left: string, right: string) => left.localeCompare(right)),
    cases: cases.sort((left: TestCaseT, right: TestCaseT) => `${left.group}.${left.name}`.localeCompare(`${right.group}.${right.name}`)) };
}

function declarationName(declaration: ts.ClassDeclaration | ts.InterfaceDeclaration): string | undefined {
  const name: ts.Identifier | undefined = declaration.name;
  if (!name) {
    // UNTRUST-ALLOW-NULLISH: Anonymous default class and interface declarations have no source identifier, and callers must skip them rather than invent a persisted type name.
    return undefined;
  }
  return nameWithTypeParameters(name.text, declaration.typeParameters);
}

function typeAliasName(declaration: ts.TypeAliasDeclaration): string {
  return nameWithTypeParameters(declaration.name.text, declaration.typeParameters);
}

function nameWithTypeParameters(name: string, parameters: readonly ts.TypeParameterDeclaration[] | undefined): string {
  if (!parameters || parameters.length === 0) return name;
  return `${name}<${parameters.map((parameter: ts.TypeParameterDeclaration): string => parameter.name.getText()).join(', ')}>`;
}

function extendedTypeName(declaration: ts.ClassDeclaration | ts.InterfaceDeclaration): string | undefined {
  const extendsClause: ts.HeritageClause | undefined = declaration.heritageClauses?.find((clause: ts.HeritageClause): boolean => clause.token === ts.SyntaxKind.ExtendsKeyword);
  if (!extendsClause) {
    // UNTRUST-ALLOW-NULLISH: A class or interface with no extends heritage clause has no base type, and the optional field must remain absent in the emitted details.
    return undefined;
  }
  const extendedType: ts.ExpressionWithTypeArguments | undefined = extendsClause.types[0];
  if (!extendedType) {
    // UNTRUST-ALLOW-NULLISH: TypeScript permits an empty heritage clause node during incomplete parsing; there is no valid base type to place in class details.
    return undefined;
  }
  const baseName: string = extendedType.expression.getText();
  if (!extendedType.typeArguments || extendedType.typeArguments.length === 0) return baseName;
  const argumentsText: string = extendedType.typeArguments.map((typeArgument: ts.TypeNode): string => typeArgument.getText()).join(', ');
  return `${baseName}<${argumentsText}>`;
}

function memberName(member: ts.NamedDeclaration): string | undefined {
  const name: ts.DeclarationName | undefined = member.name;
  if (name && (ts.isIdentifier(name) || ts.isStringLiteral(name))) return name.text;
  // UNTRUST-ALLOW-NULLISH: A computed or otherwise unsupported TypeScript property name cannot become a stable server relationship name, so this scanner intentionally omits that member without rejecting the containing declaration.
  return undefined;
}

function hasModifier(member: ts.Node, kind: ts.SyntaxKind): boolean {
  if (!ts.canHaveModifiers(member)) return false;
  return ts.getModifiers(member)?.some((modifier: ts.Modifier) : unknown => modifier.kind === kind) ?? false;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
}

function componentForSourceFile(filePath: string): string {
  let directory: string = path.dirname(filePath);
  while (path.basename(directory) !== 'src' && path.dirname(directory) !== directory) {
    if (hasModuleIndexFile(directory)) return path.basename(directory);
    directory = path.dirname(directory);
  }
  return '';
}

function hasModuleIndexFile(directory: string): boolean {
  return ['index.ts', 'index.tsx', 'fixture---index.ts', 'fixture---index.tsx'].some((filename: string): boolean => fs.existsSync(path.join(directory, filename)));
}

function isPublicMember(member: ts.Node): boolean {
  return !hasModifier(member, ts.SyntaxKind.PrivateKeyword) && !hasModifier(member, ts.SyntaxKind.ProtectedKeyword);
}

function compositeType(type: ts.TypeNode | undefined, ignoredTypeFields: ReadonlySet<string>): CompositeTypeInputT {
  if (!type) return 'unknown';
  if (ts.isTypeLiteralNode(type)) {
    const fields: CompositeTypeObjectInput = {};
    for (const member of type.members) {
      if (!ts.isPropertySignature(member)) continue;
      const name: string | undefined = memberName(member);
      if (name && !ignoredTypeFields.has(name)) Object.defineProperty(fields, name, {
        value: compositeType(member.type, ignoredTypeFields),
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    return fields;
  }
  if (ts.isUnionTypeNode(type) && type.types.every((part: ts.TypeNode) : unknown => ts.isLiteralTypeNode(part) && ts.isStringLiteral(part.literal))) {
    return type.types.map((part: ts.TypeNode) : string => ((part as ts.LiteralTypeNode).literal as ts.StringLiteral).text);
  }
  const withoutComments: string = ts.createPrinter({ removeComments: true }).printNode(ts.EmitHint.Unspecified, type, type.getSourceFile());
  return withoutComments.replace(/\s+/gu, ' ').trim();
}

interface UnionTypeDetails {
  readonly options: readonly ts.TypeNode[];
  // UNTRUST-ALLOW-BOOLEAN: The scanner derives readonly versus mutable union rendering as a stable internal classification from TypeScript syntax and member modifiers; changing this internal property to a three-state enum would add no valid scanner state.
  readonly isReadonly: boolean;
}

function unionTypeDetails(type: ts.TypeNode, checker: ts.TypeChecker): UnionTypeDetails | undefined {
  let current: ts.TypeNode = type;
  let readonlyWrapper: boolean = false;
  while (ts.isParenthesizedTypeNode(current)
    || ts.isTypeReferenceNode(current) && ts.isIdentifier(current.typeName) && current.typeName.text === 'Readonly'
    || ts.isTypeOperatorNode(current) && current.operator === ts.SyntaxKind.ReadonlyKeyword) {
    if (ts.isParenthesizedTypeNode(current)) current = current.type;
    else if (ts.isTypeReferenceNode(current)) {
      // UNTRUST-ALLOW-NULLISH: Readonly may be malformed or have no type argument while a user edits source; returning no union metadata lets normal alias scanning preserve the declaration without inventing an option type.
      const readonlyArgument: ts.TypeNode | undefined = current.typeArguments?.[0];
      // UNTRUST-ALLOW-NULLISH: A malformed Readonly type with no argument cannot provide union options, so fall back to ordinary alias scanning rather than inventing a usable type node.
      if (!readonlyArgument) return undefined;
      readonlyWrapper = true;
      current = readonlyArgument;
    } else {
      readonlyWrapper = true;
      current = current.type;
    }
  }
  // UNTRUST-ALLOW-NULLISH: A non-union alias has no union metadata; undefined tells the caller to take its ordinary alias or delegate path instead of fabricating a union representation.
  if (!ts.isUnionTypeNode(current)) return undefined;
  return {
    options: current.types,
    isReadonly: readonlyWrapper || current.types.every((option: ts.TypeNode): boolean => unionOptionIsReadonly(option, checker)),
  };
}

function unionOptionIsReadonly(option: ts.TypeNode, checker: ts.TypeChecker): boolean {
  if (ts.isParenthesizedTypeNode(option)) return unionOptionIsReadonly(option.type, checker);
  if (ts.isTypeOperatorNode(option) && option.operator === ts.SyntaxKind.ReadonlyKeyword) return true;
  if (ts.isTypeReferenceNode(option) && ts.isIdentifier(option.typeName) && option.typeName.text === 'Readonly') return true;
  const properties: readonly ts.Symbol[] = checker.getPropertiesOfType(checker.getTypeAtLocation(option));
  return properties.length > 0 && properties.every(propertyIsReadonly);
}

function propertyIsReadonly(property: ts.Symbol): boolean {
  const declarations: readonly ts.Declaration[] = property.declarations ?? [];
  return declarations.length > 0 && declarations.every(declarationIsReadonly);
}

function declarationIsReadonly(declaration: ts.Declaration): boolean {
  return ts.canHaveModifiers(declaration) && Boolean(ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Readonly);
}

function appendMember(members: Map<string, ScanField[][]>, name: string, overload: ScanField[]): void {
  const existing: ScanField[][] = members.get(name) ?? [];
  const field: ScanField | undefined = overload.at(0);
  const existingAccessor: ScanField[] | undefined = existing.find((args: ScanField[]) : unknown => args.length === 1 && (args[0]?.arg === '+GET' || args[0]?.arg === '+SET' || args[0]?.arg === '+PROP'));
  if (existingAccessor && field && (field.arg === '+GET' || field.arg === '+SET')) {
    existing.splice(existing.indexOf(existingAccessor), 1, [{ arg: '+PROP', t: field.t }]);
  } else if (!existing.some((args: ScanField[]) : unknown => JSON.stringify(args) === JSON.stringify(overload))) {
    existing.push(overload);
  }
  members.set(name, existing);
}

function scanMember(member: ts.ClassElement | ts.TypeElement, members: Map<string, ScanField[][]>, ignoredTypeFields: ReadonlySet<string>): void {
  if (!isPublicMember(member)) return;
  if (ts.isPropertyDeclaration(member) || ts.isPropertySignature(member)) {
    const name: string | undefined = memberName(member);
    if (!name || ignoredTypeFields.has(name)) return;
    appendMember(members, name, [{
      arg: hasModifier(member, ts.SyntaxKind.ReadonlyKeyword) ? '+RO' : '+RW',
      t: compositeType(member.type, ignoredTypeFields) }]);
    return;
  }
  if (ts.isMethodDeclaration(member) || ts.isMethodSignature(member)) {
    const name: string | undefined = memberName(member);
    if (!name) return;
    const argumentsList: ScanField[] = [{
      arg: '+RET',
      t: compositeType(member.type, ignoredTypeFields),
    }];
    for (const parameter of member.parameters) {
      const argumentName: string | undefined = memberName(parameter);
      if (argumentName) argumentsList.push({
        arg: argumentName,
        t: compositeType(parameter.type, ignoredTypeFields),
      });
    }
    appendMember(members, name, argumentsList);
    return;
  }
  if (ts.isCallSignatureDeclaration(member)) {
    const argumentsList: ScanField[] = [{
      arg: '+RET',
      t: compositeType(member.type, ignoredTypeFields),
    }];
    for (const parameter of member.parameters) {
      const argumentName: string | undefined = memberName(parameter);
      if (argumentName) argumentsList.push({
        arg: argumentName,
        t: compositeType(parameter.type, ignoredTypeFields),
      });
    }
    appendMember(members, '', argumentsList);
    return;
  }
  if (ts.isGetAccessorDeclaration(member) || ts.isSetAccessorDeclaration(member)) {
    const name: string | undefined = memberName(member);
    if (!name) return;
    const setterParameter: ts.ParameterDeclaration | undefined = member.parameters.at(0);
    appendMember(members, name, [{
      arg: ts.isGetAccessorDeclaration(member) ? '+GET' : '+SET',
      t: ts.isGetAccessorDeclaration(member) ? compositeType(member.type, ignoredTypeFields) : compositeType(setterParameter?.type, ignoredTypeFields) }]);
  }
}

function referenceName(typeNode: ts.TypeNode): string | undefined {
  if (ts.isTypeReferenceNode(typeNode) && ts.isIdentifier(typeNode.typeName)) return typeNode.typeName.text;
  // UNTRUST-ALLOW-NULLISH: A non-identifier TypeScript type expression has no single named declaration target for the provisional scanner relationship model, so this scanner intentionally omits that member relationship.
  return undefined;
}

function relationFor(member: ts.PropertyDeclaration | ts.PropertySignature, ignoredTypeFields: ReadonlySet<string>): ScannedClassRelationInput | undefined {
  const name: string | undefined = memberName(member);
  // UNTRUST-ALLOW-NULLISH: Properties without a stable name or explicit type cannot be represented in the current class-details contract, so the scanner intentionally omits them rather than inventing a target.
  if (!name || ignoredTypeFields.has(name) || !member.type) return undefined;
  if (ts.isArrayTypeNode(member.type)) {
    const target: string | undefined = referenceName(member.type.elementType);
    if (!target) {
      // UNTRUST-ALLOW-NULLISH: An array whose element type has no simple identifier cannot be represented as a relationship target in the provisional scanner model, so this scanner intentionally omits that property.
      return undefined;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    }
    return relationDetails(member, name, target, true);
  }
  // UNTRUST-ALLOW-NULLISH: Primitive, union, intersection, and other non-reference property types have no named declaration target in the provisional scanner model, so the scanner intentionally omits that property.
  if (!ts.isTypeReferenceNode(member.type)) return undefined;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  const target: string | undefined = referenceName(member.type);
  if (!target) {
    // UNTRUST-ALLOW-NULLISH: A qualified or computed type reference has no stable simple declaration name in the provisional scanner model, so this scanner intentionally omits that property relationship.
    return undefined;
  }
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  const firstTypeArgument: ts.TypeNode | undefined = member.type.typeArguments?.at(0);
  if (firstTypeArgument) {
    const containedTarget: string | undefined = referenceName(firstTypeArgument);
    if (!containedTarget) {
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
      // UNTRUST-ALLOW-NULLISH: A generic holding container with a non-identifier element type cannot produce a stable relationship target in the provisional scanner model, so this scanner intentionally omits that property.
      return undefined;
    }
    return relationDetails(member, name, containedTarget, true);
  }
  return relationDetails(member, name, target, false);
}
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.

function relationDetails(member: ts.PropertyDeclaration | ts.PropertySignature, name: string, target: string, many: boolean): ScannedClassRelationInput {
  if (!isPublicMember(member)) return { kind: 'UNK', name, member: name, target, many };
  return { kind: 'UNK', name, target, many };
}

interface ScannedClassInput {
  readonly name: string;
  readonly extends?: string;
  readonly component: string;
  readonly state?: ClassStateT;
  readonly aliasType?: CompositeTypeInputT;
  readonly methods: readonly ScannedClassMemberInput[];
  readonly relations: readonly ScannedClassRelationInput[];
  readonly sourceFile?: string;
  readonly modifiedAt?: string;
}

function scannedClass(declaration: ScannedClassDeclarationT, value: ScannedClassInput, sourceNode?: ts.Node): ScannedClassT {
  let details: ClassDetailsT;
  try {
    details = parseClassDetails(value, logAndThrow);
  } catch (error: unknown) {
    log('ERROR', `Scanned class validation failed for ${declaration} ${value.name}: ${String(error)}`);
    const sourceLocation: string = sourceNode
      ? `${sourceNode.getSourceFile().fileName}:${sourceNode.getSourceFile().getLineAndCharacterOfPosition(sourceNode.getStart()).line + 1}`
      : '<synthetic declaration>';
    const reason: string = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    log('ERROR', `Scanned class validation failed for ${declaration} ${value.name} at ${sourceLocation}. Reason: ${reason}\nCandidate class details: ${JSON.stringify(value)}`);
    return logAndThrow(error instanceof Error ? error : new Error(String(error)));
  }
  return {
    name: details.name,
    extends: details.extends,
    component: details.component,
    usage: details.usage,
    sourceFile: details.sourceFile,
    modifiedAt: details.modifiedAt,
    state: details.state,
    aliasType: details.aliasType,
    methods: details.methods,
    relations: details.relations,
    declaration,
  };
}

function classMember(name: string, overloads: readonly ScanField[][]): ScannedClassMemberInput {
  return {
    name,
    overloads: overloads.map((args: ScanField[]): { readonly args: readonly ScanField[] } => ({ args })),
  };
}

function classDetailsFor(declaration: ts.ClassDeclaration | ts.InterfaceDeclaration, ignoredTypeFields: ReadonlySet<string>): ScannedClassT | undefined {
  const name: string | undefined = declarationName(declaration);
  if (!name) {
    // UNTRUST-ALLOW-NULLISH: Anonymous class expressions and unnamed declarations have no stable document identity for the class-details API, so the scanner intentionally omits them from the persisted inventory.
    return undefined;
  }
  const relations: ScannedClassRelationInput[] = [];
  const memberOverloads: Map<string, ScanField[][]> = new Map<string, ScanField[][]>();
  for (const member of declaration.members) {
    scanMember(member, memberOverloads, ignoredTypeFields);
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    if (ts.isPropertyDeclaration(member) || ts.isPropertySignature(member)) {
      const relation: ScannedClassRelationInput | undefined = relationFor(member, ignoredTypeFields);
      if (relation) relations.push(relation);
    }
  }
  const extendsName: string | undefined = extendedTypeName(declaration);
  return scannedClass(ts.isClassDeclaration(declaration) ? 'CLASS' : 'INTERFACE', {
    name,
    ...(extendsName ? { extends: extendsName } : {}),
    component: componentForSourceFile(declaration.getSourceFile().fileName),
    methods: Array.from(memberOverloads.entries(), ([member, overloads]: [string, ScanField[][]]): ScannedClassMemberInput => classMember(member, overloads)),
    relations,
  }, declaration);
}

function typeAliasDetailsFor(declaration: ts.TypeAliasDeclaration, ignoredTypeFields: ReadonlySet<string>, checker: ts.TypeChecker): ScannedClassT {
  if (!ts.isFunctionTypeNode(declaration.type)) {
    const union: UnionTypeDetails | undefined = unionTypeDetails(declaration.type, checker);
    if (union) {
      const overloads: ScanField[][] = union.options.map((option: ts.TypeNode): ScanField[] => [{
        arg: union.isReadonly ? '+RO' : '+RW',
        t: compositeType(option, ignoredTypeFields),
      }]);
      return scannedClass('TYPE_ALIAS', {
        name: typeAliasName(declaration),
        component: componentForSourceFile(declaration.getSourceFile().fileName),
        state: 'union',
        methods: [classMember('', overloads)],
        relations: [],
      }, declaration);
    }
    return scannedClass('TYPE_ALIAS', {
      name: typeAliasName(declaration),
      component: componentForSourceFile(declaration.getSourceFile().fileName),
      state: 'alias',
      aliasType: compositeType(declaration.type, ignoredTypeFields),
      methods: [],
      relations: [],
    }, declaration);
  }
  const args: ScanField[] = [];
  for (const parameter of declaration.type.parameters) {
    const name: string | undefined = memberName(parameter);
    if (name) args.push({
      arg: name,
      t: compositeType(parameter.type, ignoredTypeFields),
    });
  }
  return scannedClass('TYPE_ALIAS', {
    name: typeAliasName(declaration),
    component: componentForSourceFile(declaration.getSourceFile().fileName),
    state: 'delegate',
    methods: [classMember('', [[
      {
        arg: '+RET',
        t: compositeType(declaration.type.type, ignoredTypeFields),
      },
      ...args,
    ]])],
    relations: [],
  }, declaration);
}

function moduleExportMember(exported: ts.Symbol, sourceFile: ts.SourceFile, checker: ts.TypeChecker): ScannedClassMemberInput {
  let symbol: ts.Symbol = exported;
  if ((symbol.flags & ts.SymbolFlags.Alias) !== 0) symbol = checker.getAliasedSymbol(symbol);
  const name: string = exported.getName();
  const exportedType: ts.Type = checker.getTypeOfSymbolAtLocation(symbol, sourceFile);
  const signatures: readonly ts.Signature[] = exportedType.getCallSignatures();
  if (signatures.length > 0) {
    return classMember(name, signatures.map((signature: ts.Signature): ScanField[] => moduleExportOverload(signature, sourceFile, checker)));
  }
  // UNTRUST-ALLOW-NULLISH: Some TypeScript symbols have no source declaration, so this optional lookup selects a declared type only when the symbol actually has one.
  const declaration: ts.Declaration | undefined = symbol.declarations?.[0];
  const moduleExportType: ts.Type = declaration && (ts.isClassDeclaration(declaration) || ts.isInterfaceDeclaration(declaration) || ts.isTypeAliasDeclaration(declaration) || ts.isEnumDeclaration(declaration))
    ? checker.getDeclaredTypeOfSymbol(symbol)
    : exportedType;
  return classMember(name, [[
    {
      arg: '+RO',
      t: checker.typeToString(moduleExportType, sourceFile),
    },
  ]]);
}

function moduleExportOverload(signature: ts.Signature, sourceFile: ts.SourceFile, checker: ts.TypeChecker): ScanField[] {
  const fields: ScanField[] = [{
    arg: '+RET',
    t: checker.typeToString(checker.getReturnTypeOfSignature(signature), sourceFile),
  }];
  const parameters: readonly ts.Symbol[] = signature.getParameters();
  for (let parameterIndex: number = 0; parameterIndex < parameters.length; parameterIndex += 1) {
    const parameter: ts.Symbol = parameters[parameterIndex]!;
    const parameterDeclaration: ts.Declaration = parameter.valueDeclaration ?? parameter.declarations?.[0] ?? sourceFile;
    fields.push({
      arg: parameter.getName(),
      t: checker.typeToString(checker.getTypeOfSymbolAtLocation(parameter, parameterDeclaration), parameterDeclaration),
    });
  }
  return fields;
}

function moduleDetailsFor(sourceFile: ts.SourceFile, checker: ts.TypeChecker, rootPaths: readonly string[]): ScannedClassT | undefined {
  // UNTRUST-ALLOW-NULLISH: Source files other than module index files do not define synthetic module records, so undefined signals that this file has no module details.
  if (!['index.ts', 'index.tsx', 'fixture---index.ts', 'fixture---index.tsx'].includes(path.basename(sourceFile.fileName))) return undefined;
  const name: string = moduleClassName(path.basename(path.dirname(sourceFile.fileName)));
  const moduleSymbol: ts.Symbol | undefined = checker.getSymbolAtLocation(sourceFile);
  const exports: readonly ts.Symbol[] = moduleSymbol ? checker.getExportsOfModule(moduleSymbol) : [];
  const root: string = rootPaths.find((candidate: string) : boolean => !path.relative(candidate, sourceFile.fileName).startsWith('..')) ?? rootPaths[0]!;
  return scannedClass('MODULE', {
    name,
    component: '',
    state: 'module',
    methods: exports.map((exported: ts.Symbol): ScannedClassMemberInput => moduleExportMember(exported, sourceFile, checker)),
    relations: [],
    sourceFile: path.relative(root, sourceFile.fileName).split(path.sep).join('/'),
    modifiedAt: fs.statSync(sourceFile.fileName).mtime.toISOString(),
  }, sourceFile);
}

function moduleClassName(directoryName: string): string {
  const parts: string[] = directoryName.split(/[-.]+/u);
  const firstPart: string = parts[0]!;
  const remainingParts: string = parts.slice(1).map((part: string): string => part.length === 0 ? '' : `${part[0]!.toUpperCase()}${part.slice(1)}`).join('');
  const identifier: string = `${firstPart}${remainingParts}`;
  return /^[0-9]/u.test(identifier) ? `_${identifier}` : identifier;
}

function readScannerConfig(): ScannerConfig {
  const configPath: string = fileURLToPath(new URL('../scanner.config.json', import.meta.url));
  let scannerConfigDocument: unknown;
  try {
    scannerConfigDocument = JSON.parse(fs.readFileSync(configPath, 'utf8')) as unknown;
  } catch (error: unknown) {
    log('ERROR', `Could not read scanner config ${configPath}: ${String(error)}`);
    return logAndThrow(new Error(`Could not read scanner config ${configPath}: ${String(error)}`));
  }
  if (typeof scannerConfigDocument !== 'object' || scannerConfigDocument === null || Array.isArray(scannerConfigDocument) || !('ignoredTypeFields' in scannerConfigDocument)) {
    return logAndThrow(new Error(`Scanner config ${configPath} must contain ignoredTypeFields as an array of strings.`));
  }
  const ignoredTypeFields: unknown = scannerConfigDocument.ignoredTypeFields;
  if (!Array.isArray(ignoredTypeFields) || !ignoredTypeFields.every((field: unknown): field is string => typeof field === 'string')) {
    return logAndThrow(new Error(`Scanner config ${configPath} must contain ignoredTypeFields as an array of strings.`));
  }
  return { ignoredTypeFields: new Set<string>(ignoredTypeFields) };
}

function scanClasses(rootPaths: readonly string[], ignoredTypeFields: ReadonlySet<string>): readonly ScannedClassT[] {
  const discovered: readonly string[] = rootPaths.flatMap(findFiles);
  const knownFiles: ReadonlySet<string> = new Set(discovered);
  const files: readonly string[] = discovered.filter((filePath: string) : unknown => isClassSource(filePath, knownFiles));
  console.log(`Preparing class scan from ${files.length} source files.`);
  const program: ts.Program = ts.createProgram(files, {
    allowJs: true,
    noEmit: true,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
  });
  console.log('TypeScript program ready; checking declarations and exception usage.');
  const checker: ts.TypeChecker = program.getTypeChecker();
  const exceptionDeclarations: Set<ts.Declaration> = new Set<ts.Declaration>();
  function extendsError(type: ts.Type, visited: Set<ts.Type>): boolean {
    if (visited.has(type)) return false;
    visited.add(type);
    const symbol: ts.Symbol | undefined = type.getSymbol();
    if (symbol?.name === 'Error' && symbol.getDeclarations()?.some((declaration: ts.Declaration) : unknown => program.isSourceFileDefaultLibrary(declaration.getSourceFile()))) return true;
    if (!(type.flags & ts.TypeFlags.Object)) return false;
    const objectType: ts.ObjectType = type as ts.ObjectType;
    if (!(objectType.objectFlags & ts.ObjectFlags.ClassOrInterface)) return false;
    return checker.getBaseTypes(type as ts.InterfaceType).some((base: ts.BaseType) : unknown => extendsError(base, visited));
  }
  function markException(expression: ts.Expression): void {
    const type: ts.Type = checker.getTypeAtLocation(expression);
    const types: readonly ts.Type[] = type.isUnion() ? type.types : [type];
    types.forEach((item: ts.Type) => item.getSymbol()?.getDeclarations()?.forEach((declaration: ts.Declaration) => exceptionDeclarations.add(declaration)));
  }
  function visit(node: ts.Node): void {
    if (ts.isThrowStatement(node) && node.expression) markException(node.expression);
    if (ts.isCallExpression(node) && ((ts.isIdentifier(node.expression) && node.expression.text === 'logAndThrow') || (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'logAndThrow'))) {
      const argument: ts.Expression | undefined = node.arguments.at(0);
      if (argument) markException(argument);
    }
    ts.forEachChild(node, visit);
  }
  for (const filePath of files) {
    const source: ts.SourceFile | undefined = program.getSourceFile(filePath);
    if (source) visit(source);
  }
  const details: ScannedClassT[] = [];
  for (const filePath of files) {
    const sourceFile: ts.SourceFile | undefined = program.getSourceFile(filePath);
    if (!sourceFile) continue;
    const moduleDetails: ScannedClassT | undefined = moduleDetailsFor(sourceFile, checker, rootPaths);
    if (moduleDetails) details.push(moduleDetails);
    for (const node of sourceFile.statements) {
      if (!ts.isClassDeclaration(node) && !ts.isInterfaceDeclaration(node) && !ts.isTypeAliasDeclaration(node)) continue;
      const detail: ScannedClassT | undefined = ts.isTypeAliasDeclaration(node) ? typeAliasDetailsFor(node, ignoredTypeFields, checker) : classDetailsFor(node, ignoredTypeFields);
      if (detail) {
        const root: string = rootPaths.find((candidate: string) : unknown => !path.relative(candidate, filePath).startsWith('..')) ?? rootPaths[0]!;
        const isException: boolean = exceptionDeclarations.has(node) || ts.isClassDeclaration(node) && extendsError(checker.getTypeAtLocation(node), new Set<ts.Type>());
        const usage: ScanUsageT = isException ? 'ex' : detail.usage || '';
        details.push({
          name: detail.name,
          extends: detail.extends,
          component: detail.component,
          sourceFile: new Filepath(path.relative(root, filePath).split(path.sep).join('/')),
          modifiedAt: new IsoDateTime(fs.statSync(filePath).mtime.toISOString()),
          state: detail.state,
          aliasType: detail.aliasType,
          methods: detail.methods,
          relations: detail.relations,
          declaration: detail.declaration,
          ...(usage ? { usage } : {}),
        });
      }
    }
  }
  const declarationsByName: Map<string, ScannedClassT[]> = new Map<string, ScannedClassT[]>();
  for (const detail of details) {
    const className: string = detail.name.exposeUnchecked();
    const declarations: ScannedClassT[] = declarationsByName.get(className) ?? [];
    declarations.push(detail);
    declarationsByName.set(className, declarations);
  }
  for (const [name, declarations] of declarationsByName) {
    if (declarations.length > 1) {
      const files: string[] = [...new Set(declarations
        .map((declaration: ScannedClassT) : string => declaration.sourceFile instanceof Filepath ? declaration.sourceFile.exposeUnchecked() : '')
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
        .filter((sourceFile: string): boolean => sourceFile.length > 0))];
      logAndThrow(new Error(`Class scan found duplicate declaration ${name} in files: ${files.join(', ')}.`));
    }
  }
  if (details.length === 0) {
    logAndThrow(new Error(`Class scan found no class or interface declarations in the scanned source files under: ${rootPaths.join(', ')}. Verify the scan folders and source filters.`));
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  }
  return details.sort((left: ScannedClassT, right: ScannedClassT) => left.name.exposeUnchecked().localeCompare(right.name.exposeUnchecked()));
}

function isClassSource(filePath: string, knownFiles: ReadonlySet<string>): boolean {
  const pathSegments: string[] = filePath.split(/[\\/]/u);
  const sourceDirectoryIndex: number = pathSegments.lastIndexOf('src');
  if (sourceDirectoryIndex === -1 || pathSegments.slice(sourceDirectoryIndex + 1).some((segment: string) : unknown => /^(?:test|tests|__tests__)$/iu.test(segment))) return false;
  if (!SOURCE_FILE_PATTERN.test(filePath) || /\.d\.[cm]?ts$/u.test(filePath)) return false;
  if (/\.js$/u.test(filePath) && knownFiles.has(filePath.replace(/\.js$/u, '.ts'))) return false;
  if (/\.jsx$/u.test(filePath) && knownFiles.has(filePath.replace(/\.jsx$/u, '.tsx'))) return false;
  if (/\.mjs$/u.test(filePath) && knownFiles.has(filePath.replace(/\.mjs$/u, '.mts'))) return false;
  if (/\.cjs$/u.test(filePath) && knownFiles.has(filePath.replace(/\.cjs$/u, '.cts'))) return false;
  return true;
}

async function uploadTests(projectName: string, cases: readonly TestCaseT[], serverUrl: string): Promise<void> {
  if (cases.length === 0) {
    log('INFO', 'No test functions found; test upload skipped.');
    return;
  }
  log('INFO', `Uploading ${cases.length} test cases`);
  const payload: string = JSON.stringify(cases);
  const response: Response = await loggedFetch(new URL(`/api/${projectName}/updateTests`, serverUrl), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload }, payload);
  if (!response.ok) {
    let responseBody: string;
    try {
      responseBody = await response.text();
    } catch (error: unknown) {
      log('WARN', `Could not read test upload error response body: ${String(error)}`);
      responseBody = `Unable to read response body: ${String(error)}`;
    }
    const validationDetails: string = formatTestUploadValidationDetails(responseBody, cases);
    logAndThrow(new Error(`Test upload failed with HTTP ${String(response.status)}. Server response: ${responseBody || '[empty response body]'}${validationDetails}`));
  }
  log('INFO', `Test upload completed with HTTP ${String(response.status)}`);
}

async function uploadScannedFolders(projectName: string, rootPaths: readonly string[], serverUrl: string): Promise<void> {
  const endpoint: URL = new URL(`/api/${projectName}/updateScannedFolders`, serverUrl);
  const payload: string = JSON.stringify({ folders: rootPaths });
  const response: Response = await loggedFetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  }, payload);
  const responseBody: string = await response.text();
  if (!response.ok) logAndThrow(new Error(`Scanned-folder upload failed with HTTP ${String(response.status)}. Server response: ${responseBody || '[empty response body]'}`));
  log('INFO', `Scanned-folder inventory updated with HTTP ${String(response.status)}`);
}

interface TestUploadValidationIssue {
  readonly field: string;
  readonly message: string;
}
function isTestUploadValidationIssue(value: unknown): value is TestUploadValidationIssue {
  return typeof value === 'object'
    && value !== null
    && 'field' in value
    && typeof value.field === 'string'
    && 'message' in value
    && typeof value.message === 'string';
}

function testUploadValue(cases: readonly TestCaseT[], field: string): string {
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  const match: RegExpExecArray | null = /^(\d+)\.(?:(?:prompts\.(\d+)\.(when|text))|(group|name|description|prompt))$/u.exec(field);
  if (!match) return '[submitted value unavailable]';
  const testCase: TestCaseT | undefined = cases.at(Number(match[1]));
  if (!testCase) return '[submitted value unavailable]';
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  if (match[2] !== undefined) {
    const prompt: PromptHistoryEntry | undefined = testCase.prompts.at(Number(match[2]));
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    if (!prompt) return '[submitted value unavailable]';
    return match[3] === 'when' ? prompt.when : prompt.text;
  }
  switch (match[4]) {
    case 'group': return testCase.group;
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    case 'name': return testCase.name;
    case 'description': return testCase.description;
    case 'prompt': return testCase.prompt;
    default: return '[submitted value unavailable]';
  }
}

function formatTestUploadValidationDetails(responseBody: string, cases: readonly TestCaseT[]): string {
  let response: unknown;
  try {
    response = JSON.parse(responseBody) as unknown;
  } catch (error: unknown) {
    console.warn('Could not parse the server validation details as JSON.', error);
    return '';
  }
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
  if (typeof response !== 'object' || response === null || !('issues' in response) || !Array.isArray(response.issues)) return '';
  const issues: readonly TestUploadValidationIssue[] = response.issues.filter(isTestUploadValidationIssue);
  if (issues.length === 0) return '';
  const formattedIssues: string = issues.map((issue: TestUploadValidationIssue) : string =>
    `${issue.field}\n${testUploadValue(cases, issue.field)}\n---\n${issue.message}`
  ).join('\n');
  return `\nValidation details:\n${formattedIssues}`;
}

function sourceFilesFor(rootPaths: readonly string[]): ReadonlySet<string> {
  const discovered: readonly string[] = rootPaths.flatMap(findFiles);
  const knownFiles: ReadonlySet<string> = new Set(discovered);
  const sourceFiles: Set<string> = new Set<string>();
  discovered.filter((filePath: string) : unknown => isClassSource(filePath, knownFiles)).forEach((filePath: string) => {
    const root: string = rootPaths.find((candidate: string) : unknown => !path.relative(candidate, filePath).startsWith('..')) ?? rootPaths[0]!;
    sourceFiles.add(path.relative(root, filePath).split(path.sep).join('/'));
  });
  return sourceFiles;
}

type UploadClassT = Omit<ScannedClassT, 'declaration'>;
type ClassInventoryItemT = Pick<VVInfer<typeof vv_ClassDetailsBase>, 'name' | 'extends' | 'component' | 'sourceFile' | 'state'>;
interface UploadOverload {
  args: readonly ClassMemberArgumentT[];
}

interface UploadMember {
  name: ClassMemberNameT;
  overloads: UploadOverload[];
}
type UploadClassUpdateT = Omit<ClassDetailsT, 'methods'> & { methods: UploadMember[] };
interface ClassOrigin {
  kind: 'scan';
  name: string;
  version: string;
}
function uploadMember(member: ClassMemberT): UploadMember {
  const overloads: UploadOverload[] = member.overloads.map((overload): UploadOverload => ({ args: overload.args }));
  return { name: member.name, overloads };
}

function uploadClass(detail: UploadClassT): UploadClassUpdateT {
  return {
    name: detail.name,
    extends: detail.extends,
    component: detail.component,
    usage: detail.usage,
    sourceFile: detail.sourceFile,
    modifiedAt: detail.modifiedAt,
    methods: detail.methods.map(uploadMember),
    relations: detail.relations,
    state: detail.state,
    aliasType: detail.aliasType,
  };
}

interface ClassUploadFailureDiagnostic {
  projectName: string;
  endpoint: string;
  class: UploadClassT | undefined;
  uploadedClass?: UploadClassUpdateT;
  requestPayload: unknown;
  responseStatus: number;
  responseBody: string;
}

async function uploadClassBatch(projectName: string, endpoint: URL, origin: ClassOrigin, slowtrace: SlowtraceModeT, batch: readonly UploadClassT[]): Promise<void> {
  const payload: string = JSON.stringify({
    origin: {
      kind: origin.kind,
      name: origin.name,
      version: origin.version,
    },
    classes: batch.map(uploadClass),
  });
  const response: Response = await loggedFetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  }, payload);
  const responseBody: string = await response.text();
  if (!response.ok) {
    logSlowtraceUploadFailure(projectName, endpoint, batch, payload, response, responseBody, slowtrace);
    logAndThrow(new Error(`Class upload failed with HTTP ${String(response.status)}. Server response: ${responseBody || '[empty response body]'}`));
  }
  log('INFO', `Class upload completed with HTTP ${String(response.status)}`);
}

function logSlowtraceUploadFailure(projectName: string, endpoint: URL, batch: readonly UploadClassT[], payload: string, response: Response, responseBody: string, slowtrace: SlowtraceModeT): void {
  if (slowtrace !== 'enabled') return;
  const diagnosticData: ClassUploadFailureDiagnostic = {
    projectName,
    endpoint: endpoint.toString(),
    class: batch[0],
    requestPayload: JSON.parse(payload) as unknown,
    responseStatus: response.status,
    responseBody,
  };
  if (batch.length === 1) diagnosticData.uploadedClass = uploadClass(batch[0]!);
  // UNTRUST-ALLOW-NULLISH: JSON.stringify requires null as its replacer when only pretty-print spacing is requested; using this documented sentinel preserves the exact diagnostic structure.
  const diagnostic: string = JSON.stringify(diagnosticData, null, 2);
  console.error(`SLOWTRACE class upload failure:\n${diagnostic}`);
  log('ERROR', `SLOWTRACE class upload failure:\n${diagnostic}`);
}

async function deletedClassesForRemovedDeclarations(projectName: string, classes: readonly ScannedClassT[], rootPaths: readonly string[], serverUrl: string): Promise<UploadClassT[]> {
  const response: Response = await loggedFetch(new URL(`/api/${projectName}/getClasses`, serverUrl));
  if (!response.ok) logAndThrow(new Error(`Class inventory lookup failed with HTTP ${String(response.status)}.`));
  const inventoryResponse: unknown = await response.json();
  if (!inventoryResponse || typeof inventoryResponse !== 'object' || !('classes' in inventoryResponse) || !Array.isArray(inventoryResponse.classes)) {
    return logAndThrow(new Error('Class inventory response does not contain a classes array.'));
  }
  const inventoryClasses: ClassInventoryItemT[] = inventoryResponse.classes.map((item: unknown): ClassInventoryItemT => classInventoryItem(item));
  const currentSourceFiles: ReadonlySet<string> = sourceFilesFor(rootPaths);
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
  const declarationsBySourceFile: Map<string, ReadonlySet<string>> = new Map<string, ReadonlySet<string>>();
  for (const item of classes) {
    if (!(item.sourceFile instanceof Filepath)) continue;
    const sourceFile: string = item.sourceFile.exposeUnchecked();
    const names: Set<string> = new Set<string>(declarationsBySourceFile.get(sourceFile) ?? []);
    names.add(item.name.exposeUnchecked());
    declarationsBySourceFile.set(sourceFile, names);
  }
  const deleted: UploadClassT[] = [];
  for (const item of inventoryClasses) {
    if (isRemovedDeclaration(item, currentSourceFiles, declarationsBySourceFile)) deleted.push(deletedClassUpdate(item));
  }
  return deleted;
}

function classInventoryItem(value: unknown): ClassInventoryItemT {
  if (!value || typeof value !== 'object' || !('name' in value) || !('component' in value)) {
    return logAndThrow(new Error('Class inventory contains an invalid class entry.'));
  }
  const parsed: VVInfer<typeof vv_ClassDetailsBase> = vv_ClassDetailsBase.parse({
    name: value.name,
    ...('extends' in value ? { extends: value.extends } : {}),
    component: value.component,
    ...('sourceFile' in value ? { sourceFile: value.sourceFile } : {}),
    ...('state' in value ? { state: value.state } : {}),
  });
  return parsed;
}

function isRemovedDeclaration(item: ClassInventoryItemT, currentSourceFiles: ReadonlySet<string>, declarationsBySourceFile: ReadonlyMap<string, ReadonlySet<string>>): boolean {
  if (!(item.sourceFile instanceof Filepath) || item.state === 'deleted') return false;
  const sourceFile: string = item.sourceFile.exposeUnchecked();
  const currentDeclarations: ReadonlySet<string> | undefined = declarationsBySourceFile.get(sourceFile);
  return !currentSourceFiles.has(sourceFile) || !currentDeclarations?.has(item.name.exposeUnchecked());
}

function deletedClassUpdate(item: Pick<ClassDetailsT, 'name' | 'extends' | 'component' | 'sourceFile'>): UploadClassT {
  return parseClassDetails({
    name: item.name.exposeUnchecked(),
    ...(item.extends ? { extends: item.extends } : {}),
    component: item.component === '' ? '' : item.component.exposeUnchecked(),
    sourceFile: item.sourceFile instanceof Filepath ? item.sourceFile.exposeUnchecked() : item.sourceFile,
    methods: [],
    relations: [],
    state: 'deleted',
  }, logAndThrow);
}

async function uploadClasses(projectName: string, classes: readonly ScannedClassT[], rootPaths: readonly string[], serverUrl: string, slowtrace: SlowtraceModeT): Promise<void> {
  const deleted: UploadClassT[] = await deletedClassesForRemovedDeclarations(projectName, classes, rootPaths, serverUrl);
  const updates: readonly UploadClassT[] = [...classes, ...deleted];
  log('INFO', `Uploading ${updates.length} class declarations (${deleted.length} deleted from removed source files)`);
  if (updates.length === 0) {
    log('INFO', 'No class declarations to upload');
    return;
  }
  const origin: ClassOrigin = {
    kind: 'scan',
    name: os.userInfo().username,
    version: new Date().toISOString(),
  };
  const endpoint: URL = new URL(`/api/${projectName}/updateClasses`, serverUrl);
  if (slowtrace === 'enabled') {
    log('INFO', 'Slowtrace enabled: uploading one class declaration per request');
    for (const item of updates) await uploadClassBatch(projectName, endpoint, origin, slowtrace, [item]);
    return;
  }
  await uploadClassBatch(projectName, endpoint, origin, slowtrace, updates);
}

function printClassDetails(detail: ScannedClassT): void {
  console.log(`${detail.declaration} ${detail.name.exposeUnchecked()}`);
  if (detail.state) console.log(`  STATE ${detail.state}`);
  for (const member of detail.methods) {
    for (const overload of member.overloads) {
      const args: readonly ClassMemberArgumentT[] = overload.args;
      const marker: ClassMemberArgumentT | '' = args[0] || '';
      const memberName: string = typeof member.name === 'string' ? member.name : member.name.exposeUnchecked();
      if (detail.state === 'union' && memberName === '' && marker && (marker.arg === '+RO' || marker.arg === '+RW')) {
        console.log(`  UNION OPTION ${marker.arg}: ${typeToText(marker.t)}`);
      } else if (marker && (marker.arg === '+RO' || marker.arg === '+RW')) {
        console.log(`  FIELD ${memberName} ${marker.arg}: ${typeToText(marker.t)}`);
      } else if (marker && (marker.arg === '+GET' || marker.arg === '+SET' || marker.arg === '+PROP')) {
        console.log(`  ACCESSOR ${memberName} ${marker.arg}: ${typeToText(marker.t)}`);
      } else {
// UNTRUST-ALLOW-NULLISH: Scanner and TypeScript APIs use null or undefined to represent an absent match, optional source metadata, or a receiver-free call; each affected branch checks that absence before proceeding, and replacing it with a value would alter the source or protocol semantics.
        const hasReturnType: boolean = Boolean(marker && marker.arg === '+RET');
        const parameters: ClassMemberArgumentT[] = [];
        for (const [index, argument] of args.entries()) {
          if (!hasReturnType || index > 0) parameters.push(argument);
        }
        let label: string = 'CALLABLE';
        if (detail.state === 'delegate') label = 'DELEGATE';
        else if (memberName) label = 'METHOD';
        const signature: string = `  ${label} ${memberName}(${parameters.map((field: ClassMemberArgumentT) : string => `${field.arg instanceof CodingIdentifier ? field.arg.exposeUnchecked() : field.arg}: ${typeToText(field.t)}`).join(', ')})`;
        console.log(signature);
      }
    }
  }
  detail.relations.forEach((relation: ClassRelationT) => {
    const relationName: string = relation.name instanceof CodingIdentifier ? relation.name.exposeUnchecked() : relation.name;
    console.log(`  RELATION ${relation.kind} ${relationName}: ${relation.target.exposeUnchecked()}${relation.many ? '[]' : ''}`);
  });
}

function typeToText(type: CompositeTypeValueT): string {
  if (type instanceof TypeExpression) return type.exposeUnchecked();
  if (Array.isArray(type)) return type.map((value: StringLiteral) : string => `'${value.exposeUnchecked()}'`).join(' | ');
  if (type instanceof JsonMap) return `{ ${Array.from(type.entries(), ([name, value]: readonly [CodingIdentifier, CompositeTypeValueT]): string => `${name.exposeUnchecked()}: ${typeToText(value)}`).join(', ')} }`;
  return '';
}

async function run(): Promise<void> {
  if (logOptionIndex >= 0 && (!argumentsList[logOptionIndex + 1] || argumentsList[logOptionIndex + 1]?.startsWith('--'))) logAndThrow(new Error('--logfile requires a file name.'));
  const scanArguments: CliArguments = parseScannerArguments(process.argv.slice(2));
  log('INFO', `Starting scan for project ${scanArguments.projectName} in ${scanArguments.rootPaths.join(', ')}`);
  if (scanArguments.fileTypes.includes(FILE_TYPE_TEST)) {
    const results: ScanResultT[] = scanArguments.rootPaths.map(scanTests);
    const result: ScanResultT = {
      groups: results.flatMap((item: ScanResultT) : string | readonly string[] => item.groups).sort((left: string, right: string) => left.localeCompare(right)),
      cases: results.flatMap((item: ScanResultT) : TestCaseT | readonly TestCaseT[] => item.cases).sort((left: TestCaseT, right: TestCaseT) => `${left.group}.${left.name}`.localeCompare(`${right.group}.${right.name}`)) };
    const caseNames: Set<string> = new Set<string>();
    for (const item of result.cases) {
      const identity: string = `${item.group}.${item.name}`;
      if (caseNames.has(identity)) logAndThrow(new Error(`Test scan found duplicate case ${identity}.`));
      caseNames.add(identity);
    }
    log('INFO', `Test scan completed: ${result.groups.length} groups, ${result.cases.length} cases`);
    for (let index: number = 0; index < result.groups.length; index += 1) console.log(`TEST GROUP ${result.groups[index]!}`);
    for (let index: number = 0; index < result.cases.length; index += 1) {
      const testCase: TestCaseT = result.cases[index]!;
      console.log(`TEST CASE ${testCase.group}.${testCase.name}`);
      console.log(`  DESCRIPTION ${testCase.description}`);
      console.log(`  PROMPT ${testCase.prompt}`);
    }
    if (scanArguments.serverUrl) await uploadTests(scanArguments.projectName, result.cases, scanArguments.serverUrl);
  }
  if (scanArguments.fileTypes.includes(FILE_TYPE_CLASS)) {
    const scannerConfig: ScannerConfig = readScannerConfig();
    const classes: readonly ScannedClassT[] = scanClasses(scanArguments.rootPaths, scannerConfig.ignoredTypeFields);
    log('INFO', `Class scan completed: ${classes.length} declarations`);
    classes.forEach(printClassDetails);
    if (scanArguments.serverUrl) await uploadClasses(scanArguments.projectName, classes, scanArguments.rootPaths, scanArguments.serverUrl, scanArguments.slowtrace);
  }
  if (scanArguments.serverUrl) await uploadScannedFolders(scanArguments.projectName, scanArguments.rootPaths, scanArguments.serverUrl);
}

const argumentsList: readonly string[] = process.argv.slice(2);
const logOptionIndex: number = argumentsList.indexOf('--logfile');
const logFileArgument: string = argumentsList[logOptionIndex + 1] ?? '';
const requestedLogFile: string = logOptionIndex < 0 || !logFileArgument || logFileArgument.startsWith('--') ? 'scanner.log' : logFileArgument;
try {
  initializeLog(requestedLogFile);
} catch (error: unknown) {
  console.error(formatFailure('Could not initialize scanner log:', error));
  process.exitCode = 2;
}

if (process.exitCode !== 2) void run().catch((error: unknown) => {
  console.error(formatFailure('Scanner failed:', error));
  handleScannerFailure(error);
});

function handleScannerFailure(error: unknown): void {
  const failure: string = formatFailure('Scanner failed:', error);
  try {
    log('WARN', failure);
    log('ERROR', failure);
  } catch (loggingError: unknown) {
    console.error(formatFailure('Could not write scanner log:', loggingError));
  }
  process.exitCode = 2;
}
