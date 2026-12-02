import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import type { ArgsListT, ClassDetails, ClassMember as ClassMemberT, CompositeTypeT, FieldType as FieldTypeT } from '@codaigram/shared/class-types';
import { JsonMap } from '@codaigram/shared/json-map';
import type { ScannedClassT as ClassDetailsT, ScannedUnknownRelationT as RelationT, StoredScannedClassT as StoredClassT } from '@codaigram/shared/model/class';
import type { PromptHistoryEntryT, ScannedTestCaseT as TestCaseT, TestFlowFileT, TestTypeT, WorkspaceRelativeFileT, TestScanResultT as ScanResultT } from '@codaigram/shared/model/test';
import { findSourceFiles } from '@codaigram/scan-shared';
import { formatFailure, initializeLog, log, logAndThrow, loggedFetch } from './scanner_utils.js';

enum FileType {
  Test = 'test',
  Class = 'class'
}

interface CliArguments {
  readonly rootPaths: readonly string[];
  readonly projectName: string;
  readonly fileTypes: readonly FileType[];
  readonly slowtrace: SlowtraceModeT;
  readonly serverUrl?: string;
}
type CliArgumentsT = CliArguments;
type SlowtraceModeT = 'enabled' | 'disabled';

const CASE_FILE_PATTERN: RegExp = /\.case\.(?:[cm]?[jt]s|[jt]sx)$/u;
const SOURCE_FILE_PATTERN: RegExp = /\.(?:[cm]?[jt]s|[jt]sx)$/u;
const PROJECT_NAME_PATTERN: RegExp = /^[A-Za-z][A-Za-z0-9_-]{0,99}$/u;
const IGNORED_DIRECTORY_NAMES: ReadonlySet<string> = new Set<string>(['.git', 'coverage', 'dist', 'dist-tests', 'dist-types', 'node_modules', 'test-dist']);

function parseArguments(argumentsList: readonly string[]): CliArgumentsT {
  if (argumentsList.length < 2) logAndThrow(new Error('Usage: scanner <project-name> <folder[,folder...]> --types <test|class|test,class> [--server-url <url>] [--slowtrace]'));
  const projectName: string | undefined = argumentsList[0];
  const rootArgument: string | undefined = argumentsList[1];
  if (!rootArgument || !projectName) return logAndThrow(new Error('Usage: scanner <project-name> <folder[,folder...]> --types <test|class|test,class> [--server-url <url>]'));
  if (!PROJECT_NAME_PATTERN.test(projectName)) logAndThrow(new Error('Project name must start with a letter and contain only letters, digits, hyphens, or underscores.'));
  const folders: string[] = rootArgument.split(',').map((folder: string) : string => folder.trim());
  if (folders.some((folder: string) : unknown => !folder)) logAndThrow(new Error('Every scan folder must be nonempty.'));
  const candidates: string[] = Array.from(new Set(folders.map((folder: string) : string => path.resolve(folder))));
  candidates.forEach((candidate: string) => {
    if (!fs.statSync(candidate).isDirectory()) logAndThrow(new Error('Scan folder must be a directory.'));
  });
  const rootPaths: string[] = candidates.filter((candidate: string) : unknown => !candidates.some((other: string) : unknown => other !== candidate && isInsideDirectory(candidate, other)));
  const typeOptionIndex: number = argumentsList.indexOf('--types');
  const serverUrlOptionIndex: number = argumentsList.indexOf('--server-url');
  const typeValue: string | undefined = typeOptionIndex === -1 ? FileType.Test : argumentsList[typeOptionIndex + 1];
  const typeNames: readonly string[] = typeValue?.split(',').map((item: string) : string => item.trim()) ?? [];
  if (typeNames.length === 0 || typeNames.some((item: string) : unknown => item !== FileType.Test && item !== FileType.Class)) logAndThrow(new Error('--types must be test, class, or a comma-separated combination such as test,class.'));
  const fileTypes: readonly FileType[] = typeNames.map((item: string) : FileType => item === FileType.Test ? FileType.Test : FileType.Class);
  const slowtrace: SlowtraceModeT = argumentsList.includes('--slowtrace') ? 'enabled' : 'disabled';
  if (serverUrlOptionIndex === -1) return { rootPaths, projectName, fileTypes, slowtrace };
  const serverUrl: string | undefined = argumentsList[serverUrlOptionIndex + 1];
  if (!serverUrl) return logAndThrow(new Error('--server-url requires a URL.'));
  new URL(serverUrl);
  return { rootPaths, projectName, fileTypes, serverUrl, slowtrace };
}

function isInsideDirectory(candidate: string, parent: string): boolean {
  const relative: string = path.relative(parent, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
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

function readPromptHistory(prompt: ts.ObjectLiteralExpression, casePath: string): PromptHistoryEntryT[] {
  const history: ts.Expression | undefined = propertyInitializer(prompt, 'history');
  if (!history) return [];
  if (!ts.isArrayLiteralExpression(history)) return logAndThrow(new Error(`Test case ${casePath} must define prompt.history as an array.`));
  return history.elements.map((entry: ts.Expression) : { when: string; text: string; } => {
    if (!ts.isObjectLiteralExpression(entry)) return logAndThrow(new Error(`Test case ${casePath} contains an invalid prompt history entry.`));
    const when: string = stringValue(propertyInitializer(entry, 'when'), 'prompt.history.when', casePath);
    const text: string = stringValue(propertyInitializer(entry, 'text'), 'prompt.history.text', casePath);
    if (!when.trim() || !text.trim()) return logAndThrow(new Error(`Test case ${casePath} contains an empty prompt history entry.`));
    return { when, text };
  });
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
  return undefined;
}

function metadataTitle(metadata: ts.ObjectLiteralExpression | undefined): string | undefined {
  if (!metadata) return undefined;
  const title: ts.Expression | undefined = propertyInitializer(metadata, 'title');
  if (!title || !ts.isStringLiteral(title) && !ts.isNoSubstitutionTemplateLiteral(title)) return undefined;
  return title.text;
}

function readTestMetadata(sourceFile: ts.SourceFile, fallbackDescription: string): Pick<TestCaseT, 'description' | 'prompt' | 'prompts' | 'testType'> {
  const metadata: ts.ObjectLiteralExpression | undefined = testCaseMetadata(sourceFile);
  const descriptionText: string = (metadataTitle(metadata) ?? fallbackDescription).replace(/[^\x20-\x7e]/gu, ' ').trim().slice(0, 1000);
  const description: string = descriptionText || 'Automated test';
  const promptExpression: ts.Expression | undefined = metadata ? propertyInitializer(metadata, 'prompt') : undefined;
  let prompts: PromptHistoryEntryT[] = [];
  if (promptExpression) {
    if (!ts.isObjectLiteralExpression(promptExpression)) return logAndThrow(new Error(`Test metadata in ${sourceFile.fileName} must define prompt as an object.`));
    const availability: ts.Expression | undefined = propertyInitializer(promptExpression, 'availability');
    if (availability && (!ts.isStringLiteral(availability) || availability.text !== 'available' && availability.text !== 'unavailable')) {
      return logAndThrow(new Error(`Test metadata in ${sourceFile.fileName} has invalid prompt availability.`));
    }
    prompts = readPromptHistory(promptExpression, sourceFile.fileName);
  }
  const testTypeExpression: ts.Expression | undefined = metadata ? propertyInitializer(metadata, 'testType') : undefined;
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
  readonly module: string | null;
  readonly classOrInterface: string | null;
  // UNTRUST-ALLOW-NULLISH: Calls without a receiver have no object expression to name, so null is required by the flow contract to represent that absence explicitly.
  readonly object: string | null;
  // UNTRUST-ALLOW-BOOLEAN: The generated flow document and existing bridge readers define singleton as a JSON boolean; changing its encoding needs a versioned flow-schema migration.
  readonly singleton: boolean;
  readonly calltype: 'static' | 'this' | 'object' | 'module' | 'indirect' | 'function';
  readonly call: string;
  readonly parameters: readonly { readonly name: string; readonly type: string }[];
  readonly 'return-type': string;
  readonly subcalls?: readonly TestFlowCallT[];
  readonly recursiveCall?: readonly string[];
}
type TestFlowCallT = TestFlowCall;

interface TestFlow {
  readonly testname: string;
  readonly calls: readonly TestFlowCallT[];
}
type TestFlowT = TestFlow;

interface TestFunction {
  readonly key: ts.Node;
  readonly declaration: ts.FunctionLikeDeclaration;
}
type TestFunctionT = TestFunction;

interface ActiveTestFunction {
  readonly key: ts.Node;
  readonly route: readonly string[];
}
type ActiveTestFunctionT = ActiveTestFunction;

function testCallTitle(call: ts.CallExpression, metadata: ts.ObjectLiteralExpression | undefined, fallback: string): string {
  const argument: ts.Expression | undefined = call.arguments.at(0);
  if (argument && (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))) return argument.text;
  return metadataTitle(metadata) ?? fallback;
}

function fileTestGroup(filePath: string): string {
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

function rootIdentifier(expression: ts.Expression): ts.Identifier | undefined {
  let current: ts.Expression = expression;
  while (ts.isPropertyAccessExpression(current) || ts.isElementAccessExpression(current)) current = current.expression;
  return ts.isIdentifier(current) ? current : undefined;
}

function importDeclarationFor(symbol: ts.Symbol | undefined, checker: ts.TypeChecker): ts.ImportDeclaration | undefined {
  if (!symbol) return undefined;
  const candidates: ts.Symbol[] = [symbol];
  if ((symbol.flags & ts.SymbolFlags.Alias) !== 0) candidates.push(checker.getAliasedSymbol(symbol));
  for (const candidate of candidates) {
    for (const declaration of candidate.declarations ?? []) {
      let current: ts.Node | undefined = declaration;
      while (current && !ts.isImportDeclaration(current)) current = current.parent;
      if (current && ts.isImportDeclaration(current)) return current;
    }
  }
  return undefined;
}

function moduleNameForDeclaration(declaration: ts.Declaration | undefined): string | undefined {
  if (!declaration) return undefined;
  const normalizedPath: string = declaration.getSourceFile().fileName.replaceAll('\\', '/');
  const packageMarker: string = '/node_modules/';
  const packageStart: number = normalizedPath.lastIndexOf(packageMarker);
  if (packageStart < 0) return undefined;
  const packagePath: string = normalizedPath.slice(packageStart + packageMarker.length);
  const segments: string[] = packagePath.split('/');
  return segments[0]?.startsWith('@') ? `${segments[0]}/${segments[1] ?? ''}` : segments[0];
}

function callMetadata(callExpression: ts.CallExpression, checker: ts.TypeChecker): Omit<TestFlowCallT, 'subcalls' | 'recursiveCall'> {
  const signature: ts.Signature | undefined = checker.getResolvedSignature(callExpression);
  const signatureDeclaration: ts.SignatureDeclaration | undefined = signature?.getDeclaration();
  const expression: ts.Expression = callExpression.expression;
  const propertyAccess: ts.PropertyAccessExpression | undefined = ts.isPropertyAccessExpression(expression) ? expression : undefined;
  const receiver: ts.Expression | undefined = propertyAccess?.expression;
  // UNTRUST-ALLOW-NULLISH: Direct calls have no receiver expression; receiver-based calls retain their exact source expression as object metadata for display and analysis.
  const object: string | null = receiver ? receiver.getText() : null;
  const receiverSymbol: ts.Symbol | undefined = receiver ? checker.getSymbolAtLocation(receiver) : undefined;
  const receiverImport: ts.ImportDeclaration | undefined = importDeclarationFor(receiverSymbol, checker);
  const callSymbol: ts.Symbol | undefined = propertyAccess ? checker.getSymbolAtLocation(propertyAccess.name) : checker.getSymbolAtLocation(expression);
  const callImport: ts.ImportDeclaration | undefined = importDeclarationFor(callSymbol, checker);
  const module: string | null = (receiverImport?.moduleSpecifier ?? callImport?.moduleSpecifier) && ts.isStringLiteral((receiverImport ?? callImport)!.moduleSpecifier)
    ? ((receiverImport ?? callImport)!.moduleSpecifier as ts.StringLiteral).text
    : moduleNameForDeclaration(signatureDeclaration) ?? null;
  const moduleReceiver: boolean = Boolean(receiverImport && receiver && rootIdentifier(receiver) === receiver);
  const staticCall: boolean = Boolean(signatureDeclaration && ts.canHaveModifiers(signatureDeclaration) && ts.getModifiers(signatureDeclaration)?.some((modifier: ts.Modifier) : unknown => modifier.kind === ts.SyntaxKind.StaticKeyword));
  const receiverIsThis: boolean = receiver?.kind === ts.SyntaxKind.ThisKeyword;
  const indirectNames: ReadonlySet<string> = new Set(['assign', 'deepEqual', 'deepStrictEqual', 'defineProperties', 'defineProperty', 'entries', 'equal', 'freeze', 'getPrototypeOf', 'keys', 'notDeepEqual', 'notDeepStrictEqual', 'notEqual', 'notStrictEqual', 'preventExtensions', 'seal', 'setPrototypeOf', 'strictEqual', 'values']);
  const call: string = callName(expression);
  let calltype: TestFlowCallT['calltype'] = 'function';
  const firstArgument: ts.Expression | undefined = callExpression.arguments.at(0);
  const indirectCall: boolean = indirectNames.has(call) && firstArgument !== undefined && Boolean(checker.getTypeAtLocation(firstArgument).flags & (ts.TypeFlags.Object | ts.TypeFlags.NonPrimitive));
  if (indirectCall) calltype = 'indirect';
  else if (receiverIsThis) calltype = 'this';
  else if (staticCall) calltype = 'static';
  else if (moduleReceiver || (!receiver && callImport !== undefined)) calltype = 'module';
  else if (receiver) calltype = 'object';
  let classOrInterface: string | null = null;
  const declarationParent: ts.Node | undefined = signatureDeclaration?.parent;
  if (declarationParent && (ts.isClassDeclaration(declarationParent) || ts.isInterfaceDeclaration(declarationParent))) classOrInterface = declarationParent.name?.text ?? null;
  if (!classOrInterface && receiver && !moduleReceiver) {
    const receiverType: ts.Type = checker.getTypeAtLocation(receiver);
    const typeSymbol: ts.Symbol | undefined = receiverType.aliasSymbol ?? receiverType.getSymbol();
    const declarations: readonly ts.Declaration[] = typeSymbol?.declarations ?? [];
    const classDeclaration: ts.Declaration | undefined = declarations.find((declaration: ts.Declaration) : boolean => ts.isClassDeclaration(declaration) || ts.isInterfaceDeclaration(declaration));
    if (classDeclaration && (ts.isClassDeclaration(classDeclaration) || ts.isInterfaceDeclaration(classDeclaration))) classOrInterface = classDeclaration.name?.text ?? null;
  }
  const importClause: ts.ImportClause | undefined = receiverImport?.importClause ?? callImport?.importClause;
  const singleton: boolean = moduleReceiver || Boolean(importClause?.name) || Boolean(importClause?.namedBindings && ts.isNamespaceImport(importClause.namedBindings));
  const parameters: { name: string; type: string }[] = signature?.getParameters().map((parameter: ts.Symbol) : { name: string; type: string; } => {
    const declaration: ts.Declaration | undefined = parameter.valueDeclaration ?? parameter.declarations?.[0];
    const parameterType: ts.Type = checker.getTypeOfSymbolAtLocation(parameter, declaration ?? callExpression);
    return {
      name: parameter.getName(),
      type: checker.typeToString(parameterType, declaration ?? callExpression),
    };
  }) ?? [];
  const returnType: string = signature ? checker.typeToString(checker.getReturnTypeOfSignature(signature), callExpression) : 'unknown';
  return {
    module,
    classOrInterface,
    object,
    singleton,
    calltype,
    call,
    parameters,
    'return-type': returnType,
  };
}

function testFunctionTarget(call: ts.CallExpression, checker: ts.TypeChecker): TestFunctionT | undefined {
  let symbolLocation: ts.Node = call.expression;
  if (ts.isPropertyAccessExpression(symbolLocation)) symbolLocation = symbolLocation.name;
  if (!ts.isIdentifier(symbolLocation)) return undefined;
  let symbol: ts.Symbol | undefined = checker.getSymbolAtLocation(symbolLocation);
  if (symbol && (symbol.flags & ts.SymbolFlags.Alias) !== 0) symbol = checker.getAliasedSymbol(symbol);
  const declarations: readonly ts.Declaration[] = symbol?.declarations ?? [];
  for (let declarationIndex: number = 0; declarationIndex < declarations.length; declarationIndex += 1) {
    const declaration: ts.Declaration = declarations[declarationIndex]!;
    if (ts.isFunctionDeclaration(declaration) || ts.isMethodDeclaration(declaration) || ts.isFunctionExpression(declaration) || ts.isArrowFunction(declaration)) {
      return { key: declaration, declaration };
    }
    if (ts.isVariableDeclaration(declaration) && declaration.initializer && (ts.isFunctionExpression(declaration.initializer) || ts.isArrowFunction(declaration.initializer))) {
      return { key: declaration, declaration: declaration.initializer };
    }
  }
  return undefined;
}

function testFlowCalls(node: ts.Node, checker: ts.TypeChecker, activeFunctions: readonly ActiveTestFunctionT[], route: readonly string[]): TestFlowCallT[] {
  if (ts.isCallExpression(node)) return [buildTestFlowCall(node, checker, activeFunctions, route)];
  const calls: TestFlowCallT[] = [];
  function visit(current: ts.Node): void {
    if (ts.isFunctionLike(current) && current !== node) return;
    if (ts.isCallExpression(current)) {
      calls.push(buildTestFlowCall(current, checker, activeFunctions, route));
      return;
    }
    current.forEachChild(visit);
  }
  node.forEachChild(visit);
  return calls;
}

function recursiveTestFlowCall(metadata: Omit<TestFlowCallT, 'subcalls' | 'recursiveCall'>, route: readonly string[]): TestFlowCallT {
  return {
    module: metadata.module,
    classOrInterface: metadata.classOrInterface,
    object: metadata.object,
    singleton: metadata.singleton,
    calltype: metadata.calltype,
    call: metadata.call,
    parameters: metadata.parameters,
    'return-type': metadata['return-type'],
    recursiveCall: route,
  };
}

function testFlowCallWithChildren(metadata: Omit<TestFlowCallT, 'subcalls' | 'recursiveCall'>, children: readonly TestFlowCallT[]): TestFlowCallT {
  return {
    module: metadata.module,
    classOrInterface: metadata.classOrInterface,
    object: metadata.object,
    singleton: metadata.singleton,
    calltype: metadata.calltype,
    call: metadata.call,
    parameters: metadata.parameters,
    'return-type': metadata['return-type'],
    subcalls: children,
  };
}

function buildTestFlowCall(callExpression: ts.CallExpression, checker: ts.TypeChecker, activeFunctions: readonly ActiveTestFunctionT[], parentRoute: readonly string[]): TestFlowCallT {
  const name: string = callName(callExpression.expression);
  const metadata: Omit<TestFlowCallT, 'subcalls' | 'recursiveCall'> = callMetadata(callExpression, checker);
  const callRoute: readonly string[] = [...parentRoute, name];
  const target: TestFunctionT | undefined = testFunctionTarget(callExpression, checker);
  const activeTarget: ActiveTestFunctionT | undefined = target ? activeFunctions.find((item: ActiveTestFunctionT) : unknown => item.key === target.key) : undefined;
  if (activeTarget) return recursiveTestFlowCall(metadata, activeTarget.route);

  const nextActive: readonly ActiveTestFunctionT[] = target
    ? [...activeFunctions, { key: target.key, route: callRoute }]
    : activeFunctions;
  const nestedCalls: TestFlowCallT[] = [];
  if (ts.isPropertyAccessExpression(callExpression.expression) && ts.isCallExpression(callExpression.expression.expression)) {
    nestedCalls.push(buildTestFlowCall(callExpression.expression.expression, checker, activeFunctions, callRoute));
  } else if (ts.isCallExpression(callExpression.expression)) {
    nestedCalls.push(buildTestFlowCall(callExpression.expression, checker, activeFunctions, callRoute));
  }
  callExpression.arguments.forEach((argument: ts.Expression) => {
    if (ts.isArrowFunction(argument) || ts.isFunctionExpression(argument)) nestedCalls.push(...testFlowCalls(argument, checker, nextActive, callRoute));
    else nestedCalls.push(...testFlowCalls(argument, checker, activeFunctions, callRoute));
  });
  if (target && target.declaration.body) nestedCalls.push(...testFlowCalls(target.declaration.body, checker, nextActive, callRoute));
  if (nestedCalls.length === 0) return metadata;
  return testFlowCallWithChildren(metadata, nestedCalls);
}

function testFlowForCall(sourceFile: ts.SourceFile, title: string, call: ts.CallExpression, program: ts.Program): TestFlowT {
  const checker: ts.TypeChecker = program.getTypeChecker();
  const calls: TestFlowCallT[] = [];
  const callback: ts.Expression | undefined = call.arguments.at(1);
  if (!callback || !ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback)) return logAndThrow(new Error(`Scanner test ${sourceFile.fileName} does not contain a supported test callback.`));
  calls.push(...testFlowCalls(callback, checker, [], []));
  return { testname: title, calls };
}

function writeTestFlow(flowPath: string, flow: TestFlowT): void {
  fs.writeFileSync(flowPath, `${JSON.stringify(flow, null, 2)}\n`, 'utf8');
  log('INFO', `TEST FLOW ${path.relative(process.cwd(), flowPath)}`);
}

function scanTests(rootPath: string): ScanResultT {
  const files: readonly string[] = findFiles(rootPath);
  const cases: TestCaseT[] = [];
  const groups: Set<string> = new Set<string>();
  const program: ts.Program = ts.createProgram({
    rootNames: files,
    options: {
      allowJs: true,
      checkJs: false,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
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
      writeTestFlow(flowAbsolutePath, testFlowForCall(testSourceFile, title, testCall, program));
      const flowFilePath: string = path.relative(rootPath, flowAbsolutePath).split(path.sep).join('/');
      const flowFile: TestFlowFileT = {
        workspaceFolder: path.basename(rootPath),
        path: flowFilePath,
      };
      const sourceLocation: WorkspaceRelativeFileT = {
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
      log('INFO', `TEST CASE ${groupName}.${testName} ${JSON.stringify({ description: metadata.description, prompts: metadata.prompts })}`);
    }
  }
  return {
    groups: Array.from(groups).sort((left: string, right: string) => left.localeCompare(right)),
    cases: cases.sort((left: TestCaseT, right: TestCaseT) => `${left.group}.${left.name}`.localeCompare(`${right.group}.${right.name}`)) };
}

function declarationName(declaration: ts.ClassDeclaration | ts.InterfaceDeclaration): string | undefined {
  return declaration.name?.text;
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
}

function isPublicMember(member: ts.Node): boolean {
  return !hasModifier(member, ts.SyntaxKind.PrivateKeyword) && !hasModifier(member, ts.SyntaxKind.ProtectedKeyword);
}

function compositeType(type: ts.TypeNode | undefined): CompositeTypeT {
  if (!type) return 'unknown';
  if (ts.isTypeLiteralNode(type)) {
    const fields: JsonMap<string, CompositeTypeT> = new JsonMap<string, CompositeTypeT>();
    type.members.forEach((member: ts.TypeElement) => {
      if (!ts.isPropertySignature(member)) return;
      const name: string | undefined = memberName(member);
      if (name) fields.set(name, compositeType(member.type));
    });
    return fields;
  }
  if (ts.isUnionTypeNode(type) && type.types.every((part: ts.TypeNode) : unknown => ts.isLiteralTypeNode(part) && ts.isStringLiteral(part.literal))) {
    return type.types.map((part: ts.TypeNode) : string => (part as ts.LiteralTypeNode).literal.getText().slice(1, -1));
  }
  const withoutComments: string = ts.createPrinter({ removeComments: true }).printNode(ts.EmitHint.Unspecified, type, type.getSourceFile());
  return withoutComments.replace(/\s+/gu, ' ').trim();
}

function appendMember(members: Map<string, FieldTypeT[][]>, name: string, overload: FieldTypeT[]): void {
  const existing: FieldTypeT[][] = members.get(name) ?? [];
  const field: FieldTypeT | undefined = overload.at(0);
  const existingAccessor: FieldTypeT[] | undefined = existing.find((args: FieldTypeT[]) : unknown => args.length === 1 && (args[0]?.arg === '+GET' || args[0]?.arg === '+SET' || args[0]?.arg === '+PROP'));
  if (existingAccessor && field && (field.arg === '+GET' || field.arg === '+SET')) {
    existing.splice(existing.indexOf(existingAccessor), 1, [{ arg: '+PROP', t: field.t }]);
  } else if (!existing.some((args: FieldTypeT[]) : unknown => JSON.stringify(args) === JSON.stringify(overload))) {
    existing.push(overload);
  }
  members.set(name, existing);
}

function scanMember(member: ts.ClassElement | ts.TypeElement, members: Map<string, FieldTypeT[][]>): void {
  if (!isPublicMember(member)) return;
  if (ts.isPropertyDeclaration(member) || ts.isPropertySignature(member)) {
    const name: string | undefined = memberName(member);
    if (!name) return;
    appendMember(members, name, [{
      arg: hasModifier(member, ts.SyntaxKind.ReadonlyKeyword) ? '+RO' : '+RW',
      t: compositeType(member.type) }]);
    return;
  }
  if (ts.isMethodDeclaration(member) || ts.isMethodSignature(member)) {
    const name: string | undefined = memberName(member);
    if (!name) return;
    const argumentsList: FieldTypeT[] = [{ arg: '+RET', t: compositeType(member.type) }];
    member.parameters.forEach((parameter: ts.ParameterDeclaration) => {
      const argumentName: string | undefined = memberName(parameter);
      if (argumentName) argumentsList.push({ arg: argumentName, t: compositeType(parameter.type) });
    });
    appendMember(members, name, argumentsList);
    return;
  }
  if (ts.isCallSignatureDeclaration(member)) {
    const argumentsList: FieldTypeT[] = [{ arg: '+RET', t: compositeType(member.type) }];
    member.parameters.forEach((parameter: ts.ParameterDeclaration) => {
      const argumentName: string | undefined = memberName(parameter);
      if (argumentName) argumentsList.push({ arg: argumentName, t: compositeType(parameter.type) });
    });
    appendMember(members, '', argumentsList);
    return;
  }
  if (ts.isGetAccessorDeclaration(member) || ts.isSetAccessorDeclaration(member)) {
    const name: string | undefined = memberName(member);
    if (!name) return;
    const valueParameter: ts.ParameterDeclaration | undefined = member.parameters.at(0);
    appendMember(members, name, [{
      arg: ts.isGetAccessorDeclaration(member) ? '+GET' : '+SET',
      t: ts.isGetAccessorDeclaration(member) ? compositeType(member.type) : compositeType(valueParameter?.type) }]);
  }
}

function referenceName(typeNode: ts.TypeNode): string | undefined {
  if (ts.isTypeReferenceNode(typeNode) && ts.isIdentifier(typeNode.typeName)) return typeNode.typeName.text;
  // UNTRUST-ALLOW-NULLISH: A non-identifier TypeScript type expression has no single named declaration target for the provisional scanner relationship model, so this scanner intentionally omits that member relationship.
  return undefined;
}

function relationFor(member: ts.PropertyDeclaration | ts.PropertySignature): RelationT | undefined {
  const name: string | undefined = memberName(member);
  // UNTRUST-ALLOW-NULLISH: Properties without a stable name or explicit type cannot be represented in the current class-details contract, so the scanner intentionally omits them rather than inventing a target.
  if (!name || !member.type) return undefined;
  if (ts.isArrayTypeNode(member.type)) {
    const target: string | undefined = referenceName(member.type.elementType);
    if (!target) {
      // UNTRUST-ALLOW-NULLISH: An array whose element type has no simple identifier cannot be represented as a relationship target in the provisional scanner model, so this scanner intentionally omits that property.
      return undefined;
    }
    return relationDetails(member, name, target, true);
  }
  // UNTRUST-ALLOW-NULLISH: Primitive, union, intersection, and other non-reference property types have no named declaration target in the provisional scanner model, so the scanner intentionally omits that property.
  if (!ts.isTypeReferenceNode(member.type)) return undefined;
  const target: string | undefined = referenceName(member.type);
  if (!target) {
    // UNTRUST-ALLOW-NULLISH: A qualified or computed type reference has no stable simple declaration name in the provisional scanner model, so this scanner intentionally omits that property relationship.
    return undefined;
  }
  const firstTypeArgument: ts.TypeNode | undefined = member.type.typeArguments?.at(0);
  if (firstTypeArgument) {
    const containedTarget: string | undefined = referenceName(firstTypeArgument);
    if (!containedTarget) {
      // UNTRUST-ALLOW-NULLISH: A generic holding container with a non-identifier element type cannot produce a stable relationship target in the provisional scanner model, so this scanner intentionally omits that property.
      return undefined;
    }
    return relationDetails(member, name, containedTarget, true);
  }
  return relationDetails(member, name, target, false);
}

function relationDetails(member: ts.PropertyDeclaration | ts.PropertySignature, name: string, target: string, many: boolean): RelationT {
  if (!isPublicMember(member)) return { kind: 'UNK', name, member: name, target, many };
  return { kind: 'UNK', name, target, many };
}

function classDetailsFor(declaration: ts.ClassDeclaration | ts.InterfaceDeclaration): ClassDetailsT | undefined {
  const name: string | undefined = declarationName(declaration);
  if (!name) {
    // UNTRUST-ALLOW-NULLISH: Anonymous class expressions and unnamed declarations have no stable document identity for the class-details API, so the scanner intentionally omits them from the persisted inventory.
    return undefined;
  }
  const relations: RelationT[] = [];
  const memberOverloads: Map<string, FieldTypeT[][]> = new Map<string, FieldTypeT[][]>();
  declaration.members.forEach((member: ts.ClassElement | ts.TypeElement) => {
    scanMember(member, memberOverloads);
    if (ts.isPropertyDeclaration(member) || ts.isPropertySignature(member)) {
      const relation: RelationT | undefined = relationFor(member);
      if (relation) relations.push(relation);
    }
  });
  return {
    declaration: ts.isClassDeclaration(declaration) ? 'CLASS' : 'INTERFACE',
    name,
    methods: Array.from(memberOverloads.entries(), ([name, overloads]: [string, FieldTypeT[][]]) : { name: string; overloads: FieldTypeT[][]; } => ({ name, overloads })),
    relations };
}

function typeAliasDetailsFor(declaration: ts.TypeAliasDeclaration): ClassDetailsT {
  if (!ts.isFunctionTypeNode(declaration.type)) {
    return {
      declaration: 'TYPE_ALIAS',
      name: declaration.name.text,
      state: ts.isUnionTypeNode(declaration.type) ? 'union' : 'alias',
      aliasType: compositeType(declaration.type),
      methods: [],
      relations: [],
    };
  }
  const args: FieldTypeT[] = declaration.type.parameters.flatMap((parameter: ts.ParameterDeclaration) : { arg: string; t: CompositeTypeT; }[] => {
    const name: string | undefined = memberName(parameter);
    return name ? [{ arg: name, t: compositeType(parameter.type) }] : [];
  });
  return {
    declaration: 'TYPE_ALIAS',
    name: declaration.name.text,
    state: 'delegate',
    methods: [{
      name: '',
      overloads: [[{ arg: '+RET', t: compositeType(declaration.type.type) }, ...args]],
    }],
    relations: [],
  };
}

function scanClasses(rootPaths: readonly string[]): readonly ClassDetailsT[] {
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
  files.forEach((filePath: string) => {
    const source: ts.SourceFile | undefined = program.getSourceFile(filePath);
    if (source) visit(source);
  });
  const details: ClassDetailsT[] = [];
  files.forEach((filePath: string) => {
    const sourceFile: ts.SourceFile | undefined = program.getSourceFile(filePath);
    if (!sourceFile) return;
    sourceFile.forEachChild((node: ts.Node) => {
      if (!ts.isClassDeclaration(node) && !ts.isInterfaceDeclaration(node) && !ts.isTypeAliasDeclaration(node)) return;
      const detail: ClassDetailsT | undefined = ts.isTypeAliasDeclaration(node) ? typeAliasDetailsFor(node) : classDetailsFor(node);
      if (detail) {
        if (exceptionDeclarations.has(node) || ts.isClassDeclaration(node) && extendsError(checker.getTypeAtLocation(node), new Set<ts.Type>())) detail.usage = 'ex';
        const root: string = rootPaths.find((candidate: string) : unknown => !path.relative(candidate, filePath).startsWith('..')) ?? rootPaths[0]!;
        detail.sourceFile = path.relative(root, filePath).split(path.sep).join('/');
        detail.modifiedAt = fs.statSync(filePath).mtime.toISOString();
        details.push(detail);
      }
    });
  });
  const declarationsByName: Map<string, ClassDetailsT[]> = new Map<string, ClassDetailsT[]>();
  details.forEach((detail: ClassDetailsT) => {
    const declarations: ClassDetailsT[] = declarationsByName.get(detail.name) ?? [];
    declarations.push(detail);
    declarationsByName.set(detail.name, declarations);
  });
  declarationsByName.forEach((declarations: ClassDetailsT[], name: string) => {
    if (declarations.length > 1) {
      const files: string[] = [...new Set(declarations
        .map((declaration: ClassDetailsT) : string | undefined => declaration.sourceFile)
        .filter((sourceFile: string | undefined): sourceFile is string => sourceFile !== undefined))];
      logAndThrow(new Error(`Class scan found duplicate declaration ${name} in files: ${files.join(', ')}.`));
    }
  });
  if (details.length === 0) {
    logAndThrow(new Error(`Class scan found no class or interface declarations in the scanned source files under: ${rootPaths.join(', ')}. Verify the scan folders and source filters.`));
  }
  return details.sort((left: ClassDetailsT, right: ClassDetailsT) => left.name.localeCompare(right.name));
}

function isClassSource(filePath: string, knownFiles: ReadonlySet<string>): boolean {
  const pathSegments: string[] = filePath.split(/[\\/]/u);
  if (!pathSegments.includes('src') || pathSegments.some((segment: string) : unknown => /^(?:test|tests|__tests__)$/iu.test(segment))) return false;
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

interface TestUploadValidationIssue {
  readonly field: string;
  readonly message: string;
}
type TestUploadValidationIssueT = TestUploadValidationIssue;

function isTestUploadValidationIssue(value: unknown): value is TestUploadValidationIssueT {
  return typeof value === 'object'
    && value !== null
    && 'field' in value
    && typeof value.field === 'string'
    && 'message' in value
    && typeof value.message === 'string';
}

function testUploadValue(cases: readonly TestCaseT[], field: string): string {
  const match: RegExpExecArray | null = /^(\d+)\.(?:(?:prompts\.(\d+)\.(when|text))|(group|name|description|prompt))$/u.exec(field);
  if (!match) return '[submitted value unavailable]';
  const testCase: TestCaseT | undefined = cases.at(Number(match[1]));
  if (!testCase) return '[submitted value unavailable]';
  if (match[2] !== undefined) {
    const prompt: PromptHistoryEntryT | undefined = testCase.prompts.at(Number(match[2]));
    if (!prompt) return '[submitted value unavailable]';
    return match[3] === 'when' ? prompt.when : prompt.text;
  }
  switch (match[4]) {
    case 'group': return testCase.group;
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
  if (typeof response !== 'object' || response === null || !('issues' in response) || !Array.isArray(response.issues)) return '';
  const issues: readonly TestUploadValidationIssueT[] = response.issues.filter(isTestUploadValidationIssue);
  if (issues.length === 0) return '';
  const formattedIssues: string = issues.map((issue: TestUploadValidationIssueT) : string =>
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

type UploadClassT = Omit<ClassDetailsT, 'declaration'>;
interface UploadOverload {
  args: ArgsListT;
}

interface UploadMember {
  name: string;
  overloads: UploadOverload[];
}
type UploadMemberT = UploadMember;

interface UploadClassUpdate {
  name: string;
  usage: ClassDetailsT['usage'];
  sourceFile: ClassDetailsT['sourceFile'];
  modifiedAt: ClassDetailsT['modifiedAt'];
  methods: UploadMember[];
  relations: ClassDetailsT['relations'];
  state: ClassDetailsT['state'];
  aliasType: ClassDetailsT['aliasType'];
}
type UploadClassUpdateT = UploadClassUpdate;
interface ClassOrigin {
  kind: 'scan';
  name: string;
  version: string;
}
type ClassOriginT = ClassOrigin;

async function deletedClassesForRemovedDeclarations(projectName: string, classes: readonly ClassDetailsT[], rootPaths: readonly string[], serverUrl: string): Promise<UploadClassT[]> {
  const response: Response = await loggedFetch(new URL(`/api/${projectName}/getClasses`, serverUrl));
  if (!response.ok) logAndThrow(new Error(`Class inventory lookup failed with HTTP ${String(response.status)}.`));
  const inventory: { classes: StoredClassT[] } = await response.json() as { classes: StoredClassT[] };
  const currentSourceFiles: ReadonlySet<string> = sourceFilesFor(rootPaths);
  const declarationsBySourceFile: Map<string, ReadonlySet<string>> = new Map<string, ReadonlySet<string>>();
  classes.forEach((item: ClassDetailsT) => {
    if (!item.sourceFile) return;
    const names: Set<string> = new Set<string>(declarationsBySourceFile.get(item.sourceFile) ?? []);
    names.add(item.name);
    declarationsBySourceFile.set(item.sourceFile, names);
  });
  return inventory.classes
    .filter((item: StoredClassT) : unknown => {
      if (typeof item.sourceFile !== 'string' || item.state === 'deleted') return false;
      const currentDeclarations: ReadonlySet<string> | undefined = declarationsBySourceFile.get(item.sourceFile);
      return !currentSourceFiles.has(item.sourceFile) || !currentDeclarations?.has(item.name);
    })
    .map((item: StoredClassT) : UploadClassT => ({
      name: item.name,
      methods: [],
      relations: [],
      state: 'deleted'
    }));
}

async function uploadClasses(projectName: string, classes: readonly ClassDetailsT[], rootPaths: readonly string[], serverUrl: string, slowtrace: SlowtraceModeT): Promise<void> {
  const deleted: UploadClassT[] = await deletedClassesForRemovedDeclarations(projectName, classes, rootPaths, serverUrl);
  const updates: readonly UploadClassT[] = [...classes, ...deleted];
  log('INFO', `Uploading ${updates.length} class declarations (${deleted.length} deleted from removed source files)`);
  if (updates.length === 0) {
    log('INFO', 'No class declarations to upload');
    return;
  }
  const origin: ClassOriginT = {
    kind: 'scan',
    name: os.userInfo().username,
    version: new Date().toISOString(),
  };
  const uploadClass = (detail: UploadClassT): UploadClassUpdateT => ({
    name: detail.name,
    usage: detail.usage,
    sourceFile: detail.sourceFile,
    modifiedAt: detail.modifiedAt,
    methods: detail.methods.map((member: ClassMemberT) : UploadMember => {
      const result: UploadMemberT = {
        name: member.name,
        overloads: member.overloads.map((args: ArgsListT) : UploadOverload => ({ args })),
      };
      return result;
    }),
    relations: detail.relations,
    state: detail.state,
    aliasType: detail.aliasType,
  });
  const endpoint: URL = new URL(`/api/${projectName}/updateClasses`, serverUrl);
  const upload = async (batch: readonly UploadClassT[]): Promise<void> => {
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
      body: payload }, payload);
    const responseBody: string = await response.text();
    if (!response.ok) {
      if (slowtrace === 'enabled') {
        const diagnostic: string = JSON.stringify({
          projectName,
          endpoint: endpoint.toString(),
          class: batch[0],
          uploadedClass: batch.length === 1 ? uploadClass(batch[0]!) : undefined,
          requestPayload: JSON.parse(payload) as unknown,
          responseStatus: response.status,
          responseBody,
        }, null, 2);
        console.error(`SLOWTRACE class upload failure:\n${diagnostic}`);
        log('ERROR', `SLOWTRACE class upload failure:\n${diagnostic}`);
      }
      logAndThrow(new Error(`Class upload failed with HTTP ${String(response.status)}. Server response: ${responseBody || '[empty response body]'}`));
    }
    log('INFO', `Class upload completed with HTTP ${String(response.status)}`);
  };
  if (slowtrace === 'enabled') {
    log('INFO', 'Slowtrace enabled: uploading one class declaration per request');
    for (const item of updates) await upload([item]);
    return;
  }
  await upload(updates);
}

function printClassDetails(detail: ClassDetailsT): void {
  console.log(`${detail.declaration} ${detail.name}`);
  if (detail.state) console.log(`  STATE ${detail.state}`);
  detail.methods.forEach((member: ClassMemberT) => {
    member.overloads.forEach((args: FieldTypeT[]) => {
      const marker: FieldTypeT | undefined = args.at(0);
      if (marker?.arg === '+RO' || marker?.arg === '+RW') {
        console.log(`  FIELD ${member.name} ${marker.arg}: ${typeToText(marker.t)}`);
      } else if (marker?.arg === '+GET' || marker?.arg === '+SET' || marker?.arg === '+PROP') {
        console.log(`  ACCESSOR ${member.name} ${marker.arg}: ${typeToText(marker.t)}`);
      } else {
        const returnType: FieldTypeT | undefined = marker?.arg === '+RET' ? marker : undefined;
        const parameters: FieldTypeT[] = returnType ? args.slice(1) : args;
        let label: string = 'CALLABLE';
        if (detail.state === 'delegate') label = 'DELEGATE';
        else if (member.name) label = 'METHOD';
        const signature: string = `  ${label} ${member.name}(${parameters.map((field: FieldTypeT) : string => `${field.arg}: ${typeToText(field.t)}`).join(', ')})`;
        console.log(returnType ? `${signature} => ${typeToText(returnType.t)}` : signature);
      }
    });
  });
  detail.relations.forEach((relation: ClassDetails['relations'][number]) => {
    console.log(`  RELATION ${relation.kind} ${relation.name}: ${relation.target}${relation.many ? '[]' : ''}`);
  });
}

function typeToText(type: CompositeTypeT): string {
  if (typeof type === 'string') return type;
  if (Array.isArray(type)) return type.map((value: string) : string => `'${value}'`).join(' | ');
  return `{ ${Array.from(type.entries(), ([name, value]: [string, CompositeTypeT]) : string => `${name}: ${typeToText(value)}`).join(', ')} }`;
}

async function run(): Promise<void> {
  if (logOptionIndex >= 0 && (!argumentsList[logOptionIndex + 1] || argumentsList[logOptionIndex + 1]?.startsWith('--'))) logAndThrow(new Error('--logfile requires a file name.'));
  const argumentsValue: CliArgumentsT = parseArguments(process.argv.slice(2));
  log('INFO', `Starting scan for project ${argumentsValue.projectName} in ${argumentsValue.rootPaths.join(', ')}`);
  if (argumentsValue.fileTypes.includes(FileType.Test)) {
    const results: ScanResultT[] = argumentsValue.rootPaths.map(scanTests);
    const result: ScanResultT = {
      groups: results.flatMap((item: ScanResultT) : string | readonly string[] => item.groups).sort((left: string, right: string) => left.localeCompare(right)),
      cases: results.flatMap((item: ScanResultT) : TestCaseT | readonly TestCaseT[] => item.cases).sort((left: TestCaseT, right: TestCaseT) => `${left.group}.${left.name}`.localeCompare(`${right.group}.${right.name}`)) };
    const caseNames: Set<string> = new Set<string>();
    result.cases.forEach((item: TestCaseT) => {
      const identity: string = `${item.group}.${item.name}`;
      if (caseNames.has(identity)) logAndThrow(new Error(`Test scan found duplicate case ${identity}.`));
      caseNames.add(identity);
    });
    log('INFO', `Test scan completed: ${result.groups.length} groups, ${result.cases.length} cases`);
    for (let index: number = 0; index < result.groups.length; index += 1) console.log(`TEST GROUP ${result.groups[index]!}`);
    for (let index: number = 0; index < result.cases.length; index += 1) {
      const testCase: TestCaseT = result.cases[index]!;
      console.log(`TEST CASE ${testCase.group}.${testCase.name}`);
      console.log(`  DESCRIPTION ${testCase.description}`);
      console.log(`  PROMPT ${testCase.prompt}`);
    }
    if (argumentsValue.serverUrl) await uploadTests(argumentsValue.projectName, result.cases, argumentsValue.serverUrl);
  }
  if (argumentsValue.fileTypes.includes(FileType.Class)) {
    const classes: readonly ClassDetailsT[] = scanClasses(argumentsValue.rootPaths);
    log('INFO', `Class scan completed: ${classes.length} declarations`);
    classes.forEach(printClassDetails);
    if (argumentsValue.serverUrl) await uploadClasses(argumentsValue.projectName, classes, argumentsValue.rootPaths, argumentsValue.serverUrl, argumentsValue.slowtrace);
  }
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
  const failure: string = formatFailure('Scanner failed:', error);
  try {
    log('WARN', failure);
    log('ERROR', failure);
  } catch (loggingError: unknown) {
    console.error(formatFailure('Could not write scanner log:', loggingError));
  }
  process.exitCode = 2;
});
