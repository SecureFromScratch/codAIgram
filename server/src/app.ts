import { randomUUID } from 'node:crypto';
import express from '@untrust/mandate-express';
import type { NextFunction, Request, Response, WrappedApplication } from '@untrust/mandate-express';
import { RequestValidationError } from '@untrust/mandate-core';
import { ALLOWDUPS, UNIQUE, PUBLIC, PublicDisclosure, JsonMap, ValidatedRegex, ValidatedString, ValidatedNumber, ValidationError, vv, type DisclosurePolicy, type VVInfer } from '@untrust/vv/zod';
import { CodingIdentifier, PrintableAscii } from '@untrust/vv/prebuilt';
import { ProjectName } from '@codaigram/shared/project-name';
import { FileName, RelativePath, SingleFolderName, vv_ComponentName, vv_ScannedFolderPath, vv_SourcePath, type ComponentNameT, type SourcePathT } from '@codaigram/shared/file-and-path';
import { IsoDateTime } from '@codaigram/shared/iso-date-time';
import { ActorName } from '@codaigram/shared/actor-name';
import { VersionTag } from './class-storage-values.js';

import { GenerifiedCodingIdentifier, parseClassDetails, vv_ClassDetailsBase, vv_ModifiedClassMember, vv_ModifiedClassRelation, TypeExpression, StringLiteral } from '@codaigram/shared/class-types';
import { type ClassDetailsT, type ClassRelation, type ClassStateT, type ClassUsageT, type CompositeTypeT, type CompositeTypeValueT, type FieldType, type ModifiedClassMemberOverloadT, type ModifiedClassMemberT, type ModifiedClassRelationT } from '@codaigram/shared/class-types';
import type { ClassRepository, ScannedFolderRecord, TestDetails, TestIdentifier, TestInventoryRepository, TestRecord } from './memory-repository.js';
import type { DatabaseClassChange, DatabaseClassDelta } from './memory-repository.js';
import type { ClassHistory, ClassOrigin, ClassRenameHistory, ClassUpdate, CurrentClass, CurrentMember, CurrentOverload, CurrentRelation, HistoryMember, HistoryRelation, MemberUpdate, OverloadUpdate, RelationUpdate } from './class-revision.js';
import { InvalidClassRevisionError } from './class-revision.js';
import { logAndThrow, logClientConnectionProblem, logServerRequestFinished, logServerRequestStarted, logUnhandledRequestError, logValueShape } from './server_utils.js';
import type { ServerRequestLogContext } from './server_utils.js';
import { err, ok, type Result } from 'neverthrow';

// Typical values: "example", "example with spaces"
class ShortDescription extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 1; }
  protected max(): number { return 1000; }
}
const TestDescription: typeof ShortDescription = ShortDescription;
const vv_TestType = vv.enum(['webapi', 'internalApi', 'playwright', 'vscodeApiMock', 'vscodeHostIntegration']);

class TestGroup extends ValidatedRegex<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 100, PUBLIC); }
  protected regexp() { return /^[A-Za-z][A-Za-z0-9_-]*$/; }
  protected validityDescription() { return 'Must start with a letter and contain only letters, digits, underscores, and dashes.'; }
}
const TestName: typeof FileName = FileName;
const ClassName: typeof GenerifiedCodingIdentifier = GenerifiedCodingIdentifier;
const vv_ComponentFilter = vv.union([vv_ComponentName, vv.enum(['*'])]).default('*');
class TestPrompt extends ValidatedRegex<PublicDisclosure> {
  public constructor(value: string) { super(value, 0, 10000, PUBLIC); }
  protected regexp() { return /^[^\x00-\x08\x0b\x0c\x0e-\x1f\x7f]*$/u; }
  protected validityDescription() { return 'Must not contain unsupported control characters.'; }
}

type RequestFailureStatusT = 'logged';

interface RequestLogLocals {
  requestLogContext?: ServerRequestLogContext;
  requestStartedAt?: number;
  requestFailureLogged?: RequestFailureStatusT;
}

interface ClassHistoryResponse {
  name: string;
  component: string;
  methods: HistoryMember[];
  relations: HistoryRelation[];
  renames: ClassRenameHistory[];
  state?: ClassStateT;
  usage?: ClassUsageT;
}

interface GetClassesResponse {
  classes: ClassDetailsT[];
  lastChange?: DatabaseClassChange;
}

const vv_TestFlowFile = vv.refine(vv.object({ workspaceFolder: SingleFolderName, path: RelativePath }), (value): boolean => value.path.exposeUnchecked().endsWith('.flow.json'), 'Test flow paths must end with .flow.json.');
const vv_TestSourceFile = vv.object({ workspaceFolder: SingleFolderName, path: RelativePath });
const vv_ScannedFolderUpdate = vv.object({
  folders: vv.array(vv_ScannedFolderPath, { min: 1, max: 100 }, UNIQUE),
});
/* // Typical values: "", "+RW: string", "options: { name: string }"
class OverloadSignature extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 0; }
  protected max(): number { return 256000; }
}
class EmptyOverloadSignature extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 0, 0, PUBLIC); }
  protected normalizeOrUndefine(value: string) {
    // UNTRUST-ALLOW-NULLISH: The empty flattened signature uniquely identifies a zero-argument overload; undefined rejects nonempty signatures that do not match the supported signature grammar.
    return value === '' ? value : undefined;
  }
  protected validityDescription() { return 'Must be empty.'; }
}
 */
const vv_ProjectName = vv.object({ projectName: ProjectName });
const vv_TestInventoryEntry = vv.object({
  group: TestGroup,
  name: TestName,
  description: TestDescription,
  prompt: TestPrompt
});

const vv_TestIdentifier = vv.object({ group: TestGroup, name: TestName });
const vv_TestIdentifierList = vv.array(vv_TestIdentifier, { min: 1, max: 100 }, ALLOWDUPS);

const vv_TestPromptChange = vv.object({ when: IsoDateTime, text: TestPrompt });
const vv_TestDescriptionChange = vv.object({ when: IsoDateTime, text: TestDescription });
const vv_TestHistory = vv.object({
  group: TestGroup,
  name: TestName,
  prompts: vv.array(vv_TestPromptChange, { min: 0, max: 10000 }, ALLOWDUPS),
  descriptions: vv.array(vv_TestDescriptionChange, { min: 0, max: 10000 }, ALLOWDUPS),
});
const vv_TestSummary = vv.object({
  group: TestGroup,
  name: TestName,
  description: TestDescription,
  testType: vv_TestType.optional(),
  lastChangedAt: IsoDateTime,
  sourceFile: vv_TestSourceFile.optional(),
  modifiedAt: vv.val(IsoDateTime).optional(),
  flowFile: vv_TestFlowFile.optional(),
});

const vv_TestUpdate = vv.object({
  group: TestGroup,
  name: TestName,
  description: TestDescription,
  testType: vv_TestType.optional(),
  prompt: vv.val(TestPrompt).optional(),
  prompts: vv.array(vv_TestPromptChange, { min: 0, max: 100 }, ALLOWDUPS).optional(),
  sourceFile: vv_TestSourceFile.optional(),
  modifiedAt: vv.val(IsoDateTime).optional(),
  flowFile: vv_TestFlowFile.optional(),
});
const vv_TestUpdateBatch = vv.array(vv_TestUpdate, { min: 1, max: 10000 }, ALLOWDUPS);

const vv_ClassOrigin = vv.object({
  kind: vv.enum(['scan', 'ai', 'user']),
  name: ActorName,
  version: VersionTag,
});

const vv_ClassUpdate = vv.refine(vv_ClassDetailsBase.extend({
  component: vv_ComponentName.default(''),
  renameOf: vv.val(ClassName).optional(),
  methods: vv.array(vv_ModifiedClassMember, { min: 0, max: 100 }, ALLOWDUPS),
  relations: vv.array(vv_ModifiedClassRelation, { min: 0, max: 100 }, ALLOWDUPS),
}), (value): boolean => value.state !== 'delegate' || value.methods.length === 1 && value.methods[0]?.name === '' && value.methods[0].overloads.length > 0 && value.relations.length === 0);
const vv_ClassUpdateBatch = vv.object({
  origin: vv_ClassOrigin,
  classes: vv.array(vv_ClassUpdate, { min: 1, max: 500 }, UNIQUE, classUpdateNameKey),
});

function classUpdateNameKey(value: VVInfer<typeof vv_ClassUpdate>): string {
  return value.name.exposeUnchecked();
}

function exposeCompositeType(value: CompositeTypeValueT): CompositeTypeT {
  if (value instanceof TypeExpression) return value.exposeUnchecked();
  if (value instanceof JsonMap) {
    const result: JsonMap<CodingIdentifier, CompositeTypeT> = new JsonMap<CodingIdentifier, CompositeTypeT>();
    for (const [key, nested] of value.entries()) {
      if (!(key instanceof CodingIdentifier)) return logAndThrow(new Error('A composite type key is invalid.'));
      result.set(key, exposeCompositeType(nested));
    }
    return result;
  }
  if (Array.isArray(value)) return value.map((item): string => item.exposeUnchecked());
  return logAndThrow(new Error('A composite type value is invalid.'));
}

function exposeTestUpdate(item: VVInfer<typeof vv_TestUpdate>): TestDetails {
    const result: TestDetails = {
      group: item.group.exposeUnchecked(),
      name: item.name.exposeUnchecked(),
      description: item.description.exposeUnchecked(),
      prompt: item.prompt?.exposeUnchecked() ?? '',
      prompts: (item.prompts ?? []).map((entry) : { when: string; text: string; } => ({
        when: entry.when.exposeUnchecked(),
        text: entry.text.exposeUnchecked() })),
    };
    if (item.testType) result.testType = item.testType;
    if (item.sourceFile) result.sourceFile = {
      workspaceFolder: item.sourceFile.workspaceFolder.exposeUnchecked(),
      path: item.sourceFile.path.exposeUnchecked(),
    };
    if (item.modifiedAt) result.modifiedAt = item.modifiedAt.exposeUnchecked();
    if (item.flowFile) result.flowFile = {
      workspaceFolder: item.flowFile.workspaceFolder.exposeUnchecked(),
      path: item.flowFile.path.exposeUnchecked(),
    };
    return result;
}

function exposeTestUpdateBatch(value: VVInfer<typeof vv_TestUpdateBatch>): TestDetails[] {
  return value.map(exposeTestUpdate);
}

function exposeOverloadUpdate(overload: ModifiedClassMemberOverloadT): OverloadUpdate {
  const args: FieldType[] = [];
  for (const argument of overload.args) {
    const arg: string = typeof argument.arg === 'string' ? argument.arg : argument.arg.exposeUnchecked();
    args.push({ arg, t: exposeCompositeType(argument.t) });
  }
  const item: OverloadUpdate = { args };
  if ('modifies' in overload && overload.modifies !== undefined) item.modifies = typeof overload.modifies === 'string' ? overload.modifies : overload.modifies.exposeUnchecked();
  return item;
}

function exposeClassMemberUpdate(member: ModifiedClassMemberT): MemberUpdate {
  const result: MemberUpdate = {
    name: typeof member.name === 'string' ? member.name : member.name.exposeUnchecked(),
    overloads: member.overloads.map(exposeOverloadUpdate),
  };
  if ('modifies' in member && member.modifies !== undefined) result.modifies = member.modifies.exposeUnchecked();
  return result;
}

function exposeClassRelationUpdate(relation: ModifiedClassRelationT): RelationUpdate {
  const result: RelationUpdate = {
    kind: relation.kind,
    name: typeof relation.name === 'string' ? relation.name : relation.name.exposeUnchecked(),
    target: relation.target.exposeUnchecked(),
    many: relation.many,
  };
  if (relation.member) result.member = relation.member.exposeUnchecked();
  if (relation.modifies !== undefined) result.modifies = typeof relation.modifies === 'string' ? relation.modifies : relation.modifies.exposeUnchecked();
  return result;
}

function exposeClassUpdate(value: VVInfer<typeof vv_ClassUpdate>): ClassUpdate {
  const result: ClassUpdate = {
    name: value.name.exposeUnchecked(),
    component: value.component === '' ? '' : value.component.exposeUnchecked(),
    methods: value.methods.map(exposeClassMemberUpdate),
    relations: value.relations.map(exposeClassRelationUpdate),
  };
  if (value.extends) result.extends = value.extends.exposeUnchecked();
  if (value.renameOf !== undefined) result.renameOf = value.renameOf.exposeUnchecked();
  if (value.state) result.state = value.state;
  if (value.aliasType !== undefined) result.aliasType = exposeCompositeType(value.aliasType);
  if (value.usage) result.usage = value.usage;
  result.sourceFile = value.sourceFile === 'editor' ? 'editor' : value.sourceFile.exposeUnchecked();
  if (value.modifiedAt !== undefined) result.modifiedAt = value.modifiedAt.exposeUnchecked();
  return result;
}

class RevisionDistanceDisclosure implements DisclosurePolicy<number, number> {
  toPublicValue(value: number): number { return value; }
  toPublicRepresentation(value: number): string { return String(value); }
}
const REVISION_DISTANCE_DISCLOSURE: RevisionDistanceDisclosure = new RevisionDistanceDisclosure();
// Typical values: 0, 12, 999
class RevisionDistance extends ValidatedNumber<RevisionDistanceDisclosure> {
  public constructor(value: number) { super(value, 0, 999, REVISION_DISTANCE_DISCLOSURE); }
  protected normalizeOrError(value: number): Result<number, ValidationError> { return Number.isInteger(value) ? ok(value) : err(new ValidationError(value, this.validityDescription())); }
  protected validityDescription(): string { return 'Must be an integer from 0 to 999.'; }
}
const vv_RevisionRequest = vv.object({ howFarBack: vv.number(RevisionDistance) });
const vv_ClassHistoryRequest = vv.object({
  classNames: vv.array(GenerifiedCodingIdentifier, { min: 1, max: 100 }, ALLOWDUPS),
});

class DuplicateClassError extends Error {}

type ErrorMiddlewareT = (
  error: unknown,
  request: Request,
  response: Response,
  next: NextFunction) => void;

type ProjectRequestT = Omit<Request, 'params'> & { readonly params: VVInfer<typeof vv_ProjectName> };
interface GetClassesQuery {
  readonly component: VVInfer<typeof vv_ComponentFilter>;
}
type GetClassesRequestT = Omit<Request, 'params' | 'query'> & {
  readonly params: VVInfer<typeof vv_ProjectName>;
  readonly query: GetClassesQuery;
};
type ProjectBodyRequestT<BodyT> = Omit<Request, 'params' | 'body'> & {
  readonly params: VVInfer<typeof vv_ProjectName>;
  readonly body: BodyT;
};

/**
 * The current snapshot retains per-member provenance so `getClassesHistory`
 * can reconstruct the selected class's history.  `getClasses` is deliberately
 * an inventory endpoint: its class entries must remain the public ClassDetails
 * shape, while the one project-wide latest delta is exposed as `lastChange`.
 */
function compositeTypeInputFromCurrent(value: unknown): unknown {
  if (value instanceof TypeExpression) return value.exposeUnchecked();
  if (value instanceof StringLiteral) return value.exposeUnchecked();
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.map((item: unknown): unknown => item instanceof StringLiteral || item instanceof TypeExpression ? item.exposeUnchecked() : item);
  }
  if (value instanceof JsonMap) {
    const result: object = {};
    for (const [key, nested] of value.entries()) {
      if (!(key instanceof CodingIdentifier)) return logAndThrow(new Error('A stored composite type key is invalid.'));
      Object.defineProperty(result, key.exposeUnchecked(), {
        value: compositeTypeInputFromCurrent(nested),
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    return result;
  }
  return logAndThrow(new Error('A stored composite type is invalid.'));
}

interface CompositeTypeArgumentInput {
  arg: string;
  t: unknown;
}

interface CompositeTypeOverloadInput {
  args: CompositeTypeArgumentInput[];
}

interface CompositeTypeMemberInput {
  name: string;
  overloads: CompositeTypeOverloadInput[];
}

function compositeTypeArgumentFromCurrent(argument: FieldType): CompositeTypeArgumentInput {
  return {
    arg: argument.arg,
    t: compositeTypeInputFromCurrent(argument.t),
  };
}

function compositeTypeOverloadFromCurrent(overload: CurrentOverload): CompositeTypeOverloadInput {
  return {
    args: overload.args.map(compositeTypeArgumentFromCurrent),
  };
}

function classMemberFromCurrent(member: CurrentMember): CompositeTypeMemberInput {
  return {
    name: member.name,
    overloads: member.overloads.map(compositeTypeOverloadFromCurrent),
  };
}

function classRelationFromCurrent(relation: CurrentRelation): ClassRelation {
  const result: ClassRelation = {
    kind: relation.kind,
    name: relation.name,
    target: relation.target,
    many: relation.many,
  };
  if (typeof relation.member === 'string') return { ...result, member: relation.member };
  return result;
}

function classDetailsFromCurrent(value: CurrentClass): ClassDetailsT {
  const result: ClassDetailsT = parseClassDetails({
    name: value.name,
    ...(value.extends ? { extends: value.extends } : {}),
    component: value.component,
    methods: value.methods.map(classMemberFromCurrent),
    relations: value.relations.map(classRelationFromCurrent),
    ...(value.state ? { state: value.state } : {}),
    ...(value.aliasType !== undefined
      ? {
        aliasType: compositeTypeInputFromCurrent(value.aliasType),
      }
      : {}),
    ...(value.usage ? { usage: value.usage } : {}),
    ...(value.sourceFile ? { sourceFile: value.sourceFile } : {}),
    ...(value.modifiedAt ? { modifiedAt: value.modifiedAt } : {}),
  }, logAndThrow);
  return result;
}

async function createProjectHandler(repository: ClassRepository & TestInventoryRepository, request: Request, response: Response): Promise<void> {
  const projectName: string = request.body.projectName.exposeUnchecked();
  await repository.createProject(projectName);
  response.status(201).json({ projectName });
}

interface ClassDetailsRequestBody {
  readonly classNames: readonly GenerifiedCodingIdentifier[];
}

interface ClassDetailsRequest extends ProjectRequestT {
  readonly body: ClassDetailsRequestBody;
}

async function getClassDetailsHandler(repository: ClassRepository & TestInventoryRepository, request: ClassDetailsRequest, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const names: string[] = request.body.classNames.map((className: GenerifiedCodingIdentifier) : string => className.exposeUnchecked());
  const details: ClassDetailsT[] = await repository.getDetails(projectName, names);
  response.json(details);
}

async function getClassesHandler(repository: ClassRepository & TestInventoryRepository, request: GetClassesRequestT, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  let classes: ClassDetailsT[];
  if (request.query.component === '*') classes = await classDetailsForProject(repository, projectName);
  else if (request.query.component === '') classes = await classDetailsForProject(repository, projectName, '');
  else classes = await classDetailsForProject(repository, projectName, request.query.component.exposeUnchecked());
  const result: GetClassesResponse = { classes };
  const lastChange: DatabaseClassChange | undefined = await repository.getLastClassChange(projectName);
  if (lastChange) {
    let componentFilter: string;
    if (request.query.component === '*') componentFilter = '*';
    else if (request.query.component === '') componentFilter = '';
    else componentFilter = request.query.component.exposeUnchecked();
    result.lastChange = componentFilter === '*' ? lastChange : lastClassChangeForComponent(lastChange, componentFilter, classes);
  }
  response.json(result);
}

function lastClassChangeForComponent(change: DatabaseClassChange, component: string, classes: readonly ClassDetailsT[]): DatabaseClassChange {
  if (!change.classes) return change;
  const currentClassNames: Set<string> = new Set(classes.map((item: ClassDetailsT) : string => item.name.exposeUnchecked()));
  const relevantClasses: DatabaseClassDelta[] = change.classes.filter((delta: DatabaseClassDelta): boolean =>
    currentClassNames.has(delta.name)
      || delta.renameOf !== undefined && currentClassNames.has(delta.renameOf)
      || delta.changes.some((item): boolean => item.kind === 'component' && (item.before === component || item.after === component)));
  const filteredChange: DatabaseClassChange = {
    origin: change.origin,
    changedAt: change.changedAt,
    classes: relevantClasses,
  };
  return filteredChange;
}

async function classDetailsForProject(repository: ClassRepository & TestInventoryRepository, projectName: string, component?: string): Promise<ClassDetailsT[]> {
  const current: CurrentClass[] = await repository.getClassSnapshots(projectName, component);
  const exposed: ClassDetailsT[] = current.map(classDetailsFromCurrent);
  return exposed.sort((left, right) => left.name.exposeUnchecked().localeCompare(right.name.exposeUnchecked()));
}

async function getComponentsHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectRequestT, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const classes: ClassDetailsT[] = await classDetailsForProject(repository, projectName);
  const componentNames: Set<string> = new Set<string>();
  for (const item of classes) {
    if (item.state === 'deleted') continue;
    componentNames.add(item.component === '' ? '' : item.component.exposeUnchecked());
  }
  response.json(Array.from(componentNames).sort((left: string, right: string) => left.localeCompare(right)));
}

async function getScannedFoldersHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectRequestT, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const folders: ScannedFolderRecord[] = await repository.getScannedFolders(projectName);
  response.json(folders);
}

async function updateScannedFoldersHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectBodyRequestT<VVInfer<typeof vv_ScannedFolderUpdate>>, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const folders: string[] = request.body.folders.map((folder: SourcePathT) : string => folder.exposeUnchecked());
  await repository.updateScannedFolders(projectName, folders);
  response.json({ updated: folders.length });
}

function classHistoryResponse(item: ClassHistory): ClassHistoryResponse {
  const result: ClassHistoryResponse = {
    name: item.name,
    component: item.component,
    methods: item.methods,
    relations: item.relations,
    renames: item.renames,
  };
  if (item.state) result.state = item.state;
  if (item.usage) result.usage = item.usage;
  return result;
}

async function getClassesHistoryHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectBodyRequestT<VVInfer<typeof vv_ClassHistoryRequest>>, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const history: ClassHistory[] = await repository.getClassHistory(projectName, request.body.classNames.map((item) : string => item.exposeUnchecked()));
  response.json(history.map(classHistoryResponse));
}

async function getRevisionIdsHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectBodyRequestT<VVInfer<typeof vv_RevisionRequest>>, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  response.json(await repository.getRevisionIds(projectName, request.body.howFarBack.exposeUnchecked()));
}

async function updateClassesHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectBodyRequestT<VVInfer<typeof vv_ClassUpdateBatch>>, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  logValueShape('Validated /api/updateClasses body shape', request.body);
  const batch: VVInfer<typeof vv_ClassUpdateBatch> = request.body;
  const classes: ClassUpdate[] = batch.classes.map(exposeClassUpdate);
  const origin: ClassOrigin = batch.origin.kind === 'user'
    ? {
      kind: 'user',
      name: 'yariv',
      version: batch.origin.version.exposeUnchecked(),
    }
    : {
      kind: batch.origin.kind,
      name: batch.origin.name.exposeUnchecked(),
      version: batch.origin.version.exposeUnchecked(),
    };
  await repository.updateClassSnapshots(projectName, classes, origin);
  response.json({ updated: classes.length });
}

function testSummary(item: TestRecord): VVInfer<typeof vv_TestSummary> {
  return vv_TestSummary.parse({
    group: item.group,
    name: item.name,
    description: item.description,
    ...(item.testType ? { testType: item.testType } : {}),
    lastChangedAt: item.lastChangedAt,
    ...(item.sourceFile ? { sourceFile: item.sourceFile } : {}),
    ...(item.modifiedAt ? { modifiedAt: item.modifiedAt } : {}),
    ...(item.flowFile ? { flowFile: item.flowFile } : {}),
  });
}

async function getTestsHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectRequestT, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const tests: TestRecord[] = await repository.getTests(projectName);
  response.json(tests.map(testSummary));
}

async function getTestHistoryHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectBodyRequestT<VVInfer<typeof vv_TestIdentifierList>>, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const identifiers: TestIdentifier[] = request.body.map((item) : { group: string; name: string; } => ({
    group: item.group.exposeUnchecked(),
    name: item.name.exposeUnchecked(),
  }));
  response.json((await repository.getHistory(projectName, identifiers)).map((item) : unknown => vv_TestHistory.parse(item)));
}

async function updateTestsHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectBodyRequestT<VVInfer<typeof vv_TestUpdateBatch>>, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const tests: TestDetails[] = exposeTestUpdateBatch(request.body);
  if (new Set(tests.map((item: TestDetails) : string => `${item.group}.${item.name}`)).size !== tests.length) logAndThrow(new DuplicateClassError());
  await repository.updateTests(projectName, tests);
  response.json({ updated: tests.length });
}

function logRequestMiddleware(request: Request, response: Response, next: NextFunction): void {
  const context: ServerRequestLogContext = {
    requestId: randomUUID(),
    method: request.method,
    path: request.path,
    remoteAddress: request.socket.remoteAddress ?? 'unknown',
    contentLength: request.get('content-length') ?? '',
  };
  const locals: RequestLogLocals = response.locals as RequestLogLocals;
  const startedAt: number = Date.now();
  locals.requestLogContext = context;
  locals.requestStartedAt = startedAt;
  response.setHeader('X-Request-Id', context.requestId);
  logServerRequestStarted(context);
  request.once('aborted', () => logClientConnectionProblem('Client aborted the HTTP request.', context));
  request.once('error', (error: Error) => logClientConnectionProblem('Client request stream failed.', context, error));
  response.once('error', (error: Error) => logClientConnectionProblem('Server response stream failed.', context, error));
  response.once('close', () => {
    if (!response.writableFinished) logClientConnectionProblem('Client connection closed before the server finished the response.', context);
  });
  response.once('finish', () => logServerRequestFinished(context, response.statusCode, Date.now() - startedAt, locals.requestFailureLogged === 'logged'));
  next();
}

const logRequestError: ErrorMiddlewareT = (error, _request, response, next) : void => {
  const locals: RequestLogLocals = response.locals as RequestLogLocals;
  locals.requestFailureLogged = 'logged';
  logUnhandledRequestError(error, locals.requestLogContext);
  next(error);
};

function requestValidationIssue(issue: unknown): { field: string; message: string; } {
  if (!isNonNullObject(issue)) return { field: 'body', message: 'Invalid value.' };
  const details: { readonly path?: unknown; readonly message?: unknown; } = issue as { readonly path?: unknown; readonly message?: unknown };
  const path: string = Array.isArray(details.path) ? details.path.map((item: unknown) : string => String(item)).join('.') : 'body';
  const message: string = typeof details.message === 'string' ? details.message : 'Invalid value.';
  return { field: path || 'body', message };
}

const respondToRequestError: ErrorMiddlewareT = (error, _request, response, _next) : void => {
  if (error instanceof Error && 'status' in error && error.status === 413) {
    response.status(413).json({ error: 'Request is too large.' });
  } else if (error instanceof RequestValidationError) {
    const issues: { field: string; message: string; }[] = error.issues.map(requestValidationIssue);
    response.status(400).json({ error: 'Invalid request.', source: error.source, issues });
  } else if (error instanceof DuplicateClassError || error instanceof InvalidClassRevisionError || (error instanceof SyntaxError && 'status' in error && error.status === 400)) {
    response.status(400).json({ error: 'Invalid request.' });
  } else {
    response.status(500).json({ error: 'Request could not be completed.' });
  }
};

function isNonNullObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}

const vv_ComponentQuery = vv.object({ component: vv_ComponentFilter });

export function createApp(repository: ClassRepository & TestInventoryRepository): WrappedApplication {
  const app: WrappedApplication = express();
  app.use(express.trustedMiddleware(logRequestMiddleware));
  app.use(express.json({ limit: '256kb' }));
  app.get('/health', {}, (_request, response) => { response.json({ status: 'ok' }); });
  app.get('/api/getProjects', {}, async (_request, response) : Promise<void> => {
    const projectNames: string[] = await repository.getProjects();
    response.json(projectNames);
  });
  app.post('/api/createProject', { body: vv_ProjectName }, (request, response) : Promise<void> => createProjectHandler(repository, request, response));
  app.get('/api/:projectName/getComponents', { params: vv_ProjectName }, (request, response) : Promise<void> => getComponentsHandler(repository, request, response));
  app.get('/api/:projectName/getScannedFolders', { params: vv_ProjectName }, (request, response) : Promise<void> => getScannedFoldersHandler(repository, request, response));
  app.post('/api/:projectName/updateScannedFolders', { params: vv_ProjectName, body: vv_ScannedFolderUpdate }, (request, response) : Promise<void> => updateScannedFoldersHandler(repository, request, response));
  app.post('/api/:projectName/classesDetails', {
    params: vv_ProjectName,
    body: vv.object({
      classNames: vv.array(GenerifiedCodingIdentifier, { min: 1, max: 100 }, ALLOWDUPS),
    }),
  }, async (request, response) : Promise<void> => {
    await getClassDetailsHandler(repository, request, response);
  });
  app.get('/api/:projectName/getClasses', { params: vv_ProjectName, query: vv_ComponentQuery }, (request, response) : Promise<void> => getClassesHandler(repository, request, response));
  app.post('/api/:projectName/getClassesHistory', { params: vv_ProjectName, body: vv_ClassHistoryRequest }, (request, response) : Promise<void> => getClassesHistoryHandler(repository, request, response));
  app.post('/api/:projectName/getRevisionIds', { params: vv_ProjectName, body: vv_RevisionRequest }, (request, response) : Promise<void> => getRevisionIdsHandler(repository, request, response));
  app.post('/api/:projectName/updateClasses', { params: vv_ProjectName, body: vv_ClassUpdateBatch }, (request, response) : Promise<void> => updateClassesHandler(repository, request, response));
  app.get('/api/:projectName/getTests', { params: vv_ProjectName }, (request, response) : Promise<void> => getTestsHandler(repository, request, response));
  app.post('/api/:projectName/getHistory', { params: vv_ProjectName, body: vv_TestIdentifierList }, (request, response) : Promise<void> => getTestHistoryHandler(repository, request, response));
  app.post('/api/:projectName/updateTests', { params: vv_ProjectName, body: vv_TestUpdateBatch }, (request, response) : Promise<void> => updateTestsHandler(repository, request, response));
  app.use(express.trustedMiddleware(logRequestError));
  app.use(express.trustedMiddleware(respondToRequestError));
  return app;
}
