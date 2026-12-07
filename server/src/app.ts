import { randomUUID } from 'node:crypto';
import express from '@untrust/mandate-express';
import type { NextFunction, Request, Response, WrappedApplication } from '@untrust/mandate-express';
import { RequestValidationError } from '@untrust/mandate-core';
import { ALLOWDUPS, UNIQUE, CodingIdentifier, PrintableAscii, PUBLIC, PublicDisclosure, JsonMap as VVJsonMap, ValidatedRegex, ValidatedString, ValidatedNumber, vv, vv_CodingIdentifier, type DisclosurePolicy, type Infer, type VvSchema } from '@untrust/vv/zod';
import { JsonMap } from '@codaigram/shared/json-map';
import { ProjectName } from '@codaigram/shared/project-name';
import { FileName } from '@codaigram/shared/file-name';
import { isSafeWorkspaceFolderName, isSafeWorkspaceRelativePath } from '@codaigram/shared/workspace-file-name';
import { parseClassDetails } from '@codaigram/shared/class-types';
import { type ArgsListT, type ClassDetails, type ClassMember, type CompositeTypeT, type FieldType } from '@codaigram/shared/class-types';
import type { ClassRepository, TestDetails, TestIdentifier, TestInventoryRepository, TestRecord } from './memory-repository.js';
import type { DatabaseClassChange } from './memory-repository.js';
import type { ClassHistory, ClassOrigin, ClassUpdate, CurrentClass, MemberUpdate, OverloadUpdate, RelationUpdate } from './class-revision.js';
import { InvalidClassRevisionError } from './class-revision.js';
import { logAndThrow, logClientConnectionProblem, logServerRequestFinished, logServerRequestStarted, logUnhandledRequestError, logValueShape } from './server_utils.js';
import type { ServerRequestLogContext } from './server_utils.js';

// Typical values: "example", "example with spaces"
class ShortDescription extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 1; }
  protected max(): number { return 1000; }
}
const TestDescription: typeof ShortDescription = ShortDescription;
type TestDescriptionT = ShortDescription;
const vv_TestType = vv.enum(['webapi', 'internalApi', 'playwright', 'vscodeApiMock', 'vscodeHostIntegration']);

class TestGroup extends ValidatedRegex<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 100, PUBLIC); }
  protected regexp() { return /^[A-Za-z][A-Za-z0-9_-]*$/; }
  protected validityDescription() { return 'Must start with a letter and contain only letters, digits, underscores, and dashes.'; }
}
const TestName: typeof FileName = FileName;
type TestNameT = CodingIdentifier;
const ClassName: typeof CodingIdentifier = CodingIdentifier;
type ClassNameT = CodingIdentifier;
const RelationName: typeof CodingIdentifier = CodingIdentifier;
type RelationNameT = CodingIdentifier;
const vv_RelationName = vv.union([RelationName, vv.enum([''])]);
const vv_Component = vv.union([FileName, vv.enum([''])]);
const vv_ComponentFilter = vv.union([vv_Component, vv.enum(['*'])]).default('*');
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
  methods: ClassHistory['methods'];
  relations: ClassHistory['relations'];
  renames: ClassHistory['renames'];
  state?: ClassHistory['state'];
  usage?: ClassHistory['usage'];
}

interface GetClassesResponse {
  classes: ClassDetails[];
  lastChange?: DatabaseClassChange;
}
// Typical values: "example", "example with spaces"
class WorkspaceFolderName extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 200, PUBLIC); }
  protected normalizeOrUndefine(value: string): string | undefined { return isSafeWorkspaceFolderName(value) ? value : undefined; }
  protected validityDescription(): string { return 'Must contain Unicode letters, numbers, spaces, and filename punctuation; path separators, reserved filename characters, repeated dots, and trailing dots are not allowed.'; }
}
class TestFlowRelativePath extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 1024, PUBLIC); }
  protected normalizeOrUndefine(value: string): string | undefined { return isSafeWorkspaceRelativePath(value) && value.endsWith('.flow.json') ? value : undefined; }
  protected validityDescription() { return 'Must be a safe Unicode workspace-relative .flow.json path without traversal segments.'; }
}
class WorkspaceRelativePath extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 1024, PUBLIC); }
  protected normalizeOrUndefine(value: string): string | undefined { return isSafeWorkspaceRelativePath(value) ? value : undefined; }
  protected validityDescription() { return 'Must be a safe Unicode workspace-relative path without traversal segments.'; }
}
function buildVv_TestFlowFile() { return vv.object({
  workspaceFolder: WorkspaceFolderName,
  path: TestFlowRelativePath,
}); }
type Vv_TestFlowFileSchemaT = ReturnType<typeof buildVv_TestFlowFile>;
const vv_TestFlowFile: Vv_TestFlowFileSchemaT = buildVv_TestFlowFile();
function buildVv_TestSourceFile() { return vv.object({
  workspaceFolder: WorkspaceFolderName,
  path: WorkspaceRelativePath,
}); }
type Vv_TestSourceFileSchemaT = ReturnType<typeof buildVv_TestSourceFile>;
const vv_TestSourceFile: Vv_TestSourceFileSchemaT = buildVv_TestSourceFile();
class Timestamp extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 16, 24, PUBLIC); }
  protected normalizeOrUndefine(value: string) {
    // UNTRUST-ALLOW-NULLISH: RegExp.exec uses null to signal a failed timestamp match; retaining that explicit sentinel lets this validator reject malformed input before parsing any captured fields.
    const iso: RegExpExecArray | null = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{3}))?Z$/.exec(value);
    // UNTRUST-ALLOW-NULLISH: This legacy timestamp expression also returns null when unmatched, which is required to distinguish invalid input from a valid captured date.
    const legacy: RegExpExecArray | null = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(value);
    // UNTRUST-ALLOW-NULLISH: Both supported timestamp regular expressions use null for no match; keeping that explicit result allows invalid input to be rejected without confusing it with an empty timestamp.
    const parts: RegExpExecArray | null = iso ?? legacy;
    // UNTRUST-ALLOW-NULLISH: VV's normalizeOrUndefine hook requires undefined to signal that neither accepted timestamp format matched, so validation can report the original value as invalid.
    if (!parts) return undefined;

    // UNTRUST-ALLOW-NULLISH: Optional timestamp capture groups are absent when the accepted legacy form omits seconds or milliseconds; zero is the defined default in that format.
    const [, yearText, monthText, dayText, hourText, minuteText, secondText, millisecondText]: RegExpExecArray = parts;
    const year: number = Number(yearText);
    const month: number = Number(monthText);
    const day: number = Number(dayText);
    const hour: number = Number(hourText);
    const minute: number = Number(minuteText);
    const second: number = Number(secondText ?? 0);
    const milliseconds: number = Number(millisecondText ?? 0);
    const date: Date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    date.setUTCHours(hour, minute, second, milliseconds);
    const validTimestamp: boolean = date.getUTCFullYear() === year
      && date.getUTCMonth() === month - 1
      && date.getUTCDate() === day
      && date.getUTCHours() === hour
      && date.getUTCMinutes() === minute
      && date.getUTCSeconds() === second
      && date.getUTCMilliseconds() === milliseconds;
    if (validTimestamp) return value;
    // UNTRUST-ALLOW-NULLISH: Timestamp normalization returns undefined for impossible or out-of-range dates so VV can reject the supplied value rather than silently accepting JavaScript's date rollover during normalization.
    return undefined;
  }
  protected validityDescription() { return 'Must match YYYY-MM-DDTHH:mm:ss[.sss]Z or YYYY/MM/DD HH:mm and contain a valid date and time.'; }
}
// Typical values: "api-test", "scanner-os-user", "assistant"
class ActorName extends ValidatedRegex<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 100, PUBLIC); }
  protected regexp() { return /^[A-Za-z][A-Za-z0-9_-]*$/; }
  protected validityDescription() { return 'Must start with a letter and contain only letters, digits, underscores, and dashes.'; }
}
// Typical values: "example", "example with spaces"
class VersionTag extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 1; }
  protected max(): number { return 100; }
}
// Typical values: "", "+RW: string", "options: { name: string }"
class OverloadSignature extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 0; }
  protected max(): number { return 256000; }
}
// Typical values: "read", "display name", "with-dash"
class MemberName extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 1; }
  protected max(): number { return 1000; }
}
// Typical values: ""
class EmptyMemberName extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 0, 0, PUBLIC); }
  protected normalizeOrUndefine(value: string) {
    // UNTRUST-ALLOW-NULLISH: VV uses undefined to reject any value other than the one permitted empty member-name sentinel, preserving the distinction between invalid values and this valid special case.
    return value === '' ? value : undefined;
  }
  protected validityDescription() { return 'Must be empty.'; }
}
class SourceFilePath extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 1024, PUBLIC); }
  protected normalizeOrUndefine(value: string) {
    // UNTRUST-ALLOW-NULLISH: Undefined lets VV reject source paths containing control characters before they are stored or exposed through the API, keeping malformed paths out of persistence and responses.
    return /^[^\x00-\x1f\x7f]+$/u.test(value) ? value : undefined;
  }
  protected validityDescription() { return 'Must not contain control characters.'; }
}
function buildVv_ProjectName() { return vv.object({ projectName: ProjectName }); }
type Vv_ProjectNameSchemaT = ReturnType<typeof buildVv_ProjectName>;
const vv_ProjectName: Vv_ProjectNameSchemaT = buildVv_ProjectName();
function buildVv_TestInventoryEntry() { return vv.object({
  group: TestGroup,
  name: TestName,
  description: TestDescription,
  prompt: TestPrompt
}); }
type Vv_TestInventoryEntrySchemaT = ReturnType<typeof buildVv_TestInventoryEntry>;
const vv_TestInventoryEntry: Vv_TestInventoryEntrySchemaT = buildVv_TestInventoryEntry();

function buildVv_TestIdentifier() { return vv.object({ group: TestGroup, name: TestName }); }
type Vv_TestIdentifierSchemaT = ReturnType<typeof buildVv_TestIdentifier>;
const vv_TestIdentifier: Vv_TestIdentifierSchemaT = buildVv_TestIdentifier();
function buildVv_TestIdentifierList() { return vv.array(vv_TestIdentifier, { min: 1, max: 100 }, ALLOWDUPS); }
type Vv_TestIdentifierListSchemaT = ReturnType<typeof buildVv_TestIdentifierList>;
const vv_TestIdentifierList: Vv_TestIdentifierListSchemaT = buildVv_TestIdentifierList();

function buildVv_TestPromptChange() { return vv.object({ when: Timestamp, text: TestPrompt }); }
type Vv_TestPromptChangeSchemaT = ReturnType<typeof buildVv_TestPromptChange>;
const vv_TestPromptChange: Vv_TestPromptChangeSchemaT = buildVv_TestPromptChange();
function buildVv_TestDescriptionChange() { return vv.object({ when: Timestamp, text: TestDescription }); }
type Vv_TestDescriptionChangeSchemaT = ReturnType<typeof buildVv_TestDescriptionChange>;
const vv_TestDescriptionChange: Vv_TestDescriptionChangeSchemaT = buildVv_TestDescriptionChange();
function buildVv_TestHistory() { return vv.object({
  group: TestGroup,
  name: TestName,
  prompts: vv.array(vv_TestPromptChange, { min: 0, max: 10000 }, ALLOWDUPS),
  descriptions: vv.array(vv_TestDescriptionChange, { min: 0, max: 10000 }, ALLOWDUPS),
}); }
type Vv_TestHistorySchemaT = ReturnType<typeof buildVv_TestHistory>;
const vv_TestHistory: Vv_TestHistorySchemaT = buildVv_TestHistory();
function buildVv_TestSummary() { return vv.object({
  group: TestGroup,
  name: TestName,
  description: TestDescription,
  testType: vv_TestType.optional(),
  lastChangedAt: Timestamp,
  sourceFile: vv_TestSourceFile.optional(),
  modifiedAt: vv.val(Timestamp).optional(),
  flowFile: vv_TestFlowFile.optional(),
}); }
type Vv_TestSummarySchemaT = ReturnType<typeof buildVv_TestSummary>;
const vv_TestSummary: Vv_TestSummarySchemaT = buildVv_TestSummary();

function buildVv_TestUpdate() { return vv.object({
  group: TestGroup,
  name: TestName,
  description: TestDescription,
  testType: vv_TestType.optional(),
  prompt: vv.val(TestPrompt).optional(),
  prompts: vv.array(vv_TestPromptChange, { min: 0, max: 100 }, ALLOWDUPS).optional(),
  sourceFile: vv_TestSourceFile.optional(),
  modifiedAt: vv.val(Timestamp).optional(),
  flowFile: vv_TestFlowFile.optional(),
}); }
type Vv_TestUpdateSchemaT = ReturnType<typeof buildVv_TestUpdate>;
const vv_TestUpdate: Vv_TestUpdateSchemaT = buildVv_TestUpdate();
function buildVv_TestUpdateBatch() { return vv.array(vv_TestUpdate, { min: 1, max: 10000 }, ALLOWDUPS); }
type Vv_TestUpdateBatchSchemaT = ReturnType<typeof buildVv_TestUpdateBatch>;
const vv_TestUpdateBatch: Vv_TestUpdateBatchSchemaT = buildVv_TestUpdateBatch();

// Typical values: "example", "example with spaces"
class TypeExpression extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 1; }
  protected max(): number { return 1000; }
};
// Typical values: "chat/ask", "hello world", "options"
// Typical values: "example", "example with spaces"
class StringLiteral extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 1; }
  protected max(): number { return 1000; }
}
// Typical values: "options", "value", "+GET", "+RET"
const vv_FieldArgument = vv.union([
  vv.enum(['+RO', '+RW', '+GET', '+SET', '+PROP', '+RET']),
  CodingIdentifier,
]);
type CompositeTypeValueT = TypeExpression | StringLiteral[] | VVJsonMap<CodingIdentifier, CompositeTypeValueT>;
function buildCompositeTypeSchema(): VvSchema<CompositeTypeValueT> {
  const enumLiterals = vv.array(StringLiteral, { min: 0, max: 100 }, ALLOWDUPS);
  function buildNamedTuple() { return vv.recordMap(CodingIdentifier, vv_CompositeType, { min: 0, max: 100 }); }
  type NamedTupleSchemaT = ReturnType<typeof buildNamedTuple>;
  const namedTuple: NamedTupleSchemaT = buildNamedTuple();
  return vv.union([TypeExpression, enumLiterals, namedTuple]);
}
const vv_CompositeType: VvSchema<CompositeTypeValueT> = vv.lazy(buildCompositeTypeSchema);
type FieldMutabilityT = 'm' | 'x' | 'r';
interface FieldDescriptorSchemaShape {
  t: VvSchema<CompositeTypeValueT>;
  mutability: VvSchema<FieldMutabilityT | undefined>;
}
const vv_FieldDescriptorShape: FieldDescriptorSchemaShape = {
  t: vv_CompositeType,
  mutability: vv.enum(['m', 'x', 'r']).optional() };

const vv_RelationKindDefinition = vv.enum(['OWNS', 'REF', 'UNK']);

function buildVv_ClassOrigin() { return vv.object({
  kind: vv.enum(['scan', 'ai', 'user']),
  name: ActorName,
  version: VersionTag,
}); }
type Vv_ClassOriginSchemaT = ReturnType<typeof buildVv_ClassOrigin>;
const vv_ClassOrigin: Vv_ClassOriginSchemaT = buildVv_ClassOrigin();
function buildVv_FieldType() { return vv.object({ arg: vv_FieldArgument, ...vv_FieldDescriptorShape }); }
type Vv_FieldTypeSchemaT = ReturnType<typeof buildVv_FieldType>;
const vv_FieldType: Vv_FieldTypeSchemaT = buildVv_FieldType();
function buildVv_CallableFieldType() { return vv.object({
  arg: vv.union([vv.enum(['+RET']), CodingIdentifier]),
  ...vv_FieldDescriptorShape,
}); }
type Vv_CallableFieldTypeSchemaT = ReturnType<typeof buildVv_CallableFieldType>;
const vv_CallableFieldType: Vv_CallableFieldTypeSchemaT = buildVv_CallableFieldType();
function buildVv_Overload() { return vv.refine(vv.object({
  args: vv.array(vv_FieldType, { min: 0, max: 100 }, ALLOWDUPS),
  modifies: vv.val(OverloadSignature).optional(),
}), (value): boolean => value.args.every((field, index): boolean => field.arg !== '+RET' || index === 0)); }
type Vv_OverloadSchemaT = ReturnType<typeof buildVv_Overload>;
const vv_Overload: Vv_OverloadSchemaT = buildVv_Overload();
function buildVv_CallableOverload() { return vv.refine(vv.object({
  args: vv.array(vv_CallableFieldType, { min: 0, max: 100 }, ALLOWDUPS),
  modifies: vv.val(OverloadSignature).optional(),
}), (value): boolean => value.args.every((field, index): boolean => field.arg !== '+RET' || index === 0)); }
type Vv_CallableOverloadSchemaT = ReturnType<typeof buildVv_CallableOverload>;
const vv_CallableOverload: Vv_CallableOverloadSchemaT = buildVv_CallableOverload();
function buildVv_ClassMember() { return vv.union([
  vv.object({
    name: MemberName,
    overloads: vv.array(vv_Overload, { min: 0, max: 100 }, ALLOWDUPS),
    modifies: vv.val(MemberName).optional() }),
  vv.object({
    name: EmptyMemberName,
    overloads: vv.array(vv_CallableOverload, { min: 1, max: 100 }, ALLOWDUPS),
    modifies: vv.val(MemberName).optional() }),
]); }
type Vv_ClassMemberSchemaT = ReturnType<typeof buildVv_ClassMember>;
const vv_ClassMember: Vv_ClassMemberSchemaT = buildVv_ClassMember();
function buildVv_ClassRelation() { return vv.object({
  kind: vv_RelationKindDefinition,
  name: vv_RelationName,
  member: vv_CodingIdentifier.optional(),
  target: ClassName,
  many: vv.boolean(),
  modifies: vv_RelationName.optional(),
}); }
type Vv_ClassRelationSchemaT = ReturnType<typeof buildVv_ClassRelation>;
const vv_ClassRelation: Vv_ClassRelationSchemaT = buildVv_ClassRelation();
function buildVv_ClassUpdate() { return vv.refine(vv.object({
  name: ClassName,
  component: vv_Component.default(''),
  renameOf: vv.val(ClassName).optional(),
  state: vv.enum(['partial', 'deleted', 'delegate', 'union', 'alias', 'module']).optional(),
  aliasType: vv_CompositeType.optional(),
  usage: vv.enum(['ex', 'dto']).optional(),
  sourceFile: vv.val(SourceFilePath).optional(),
  modifiedAt: vv.val(Timestamp).optional(),
  methods: vv.array(vv_ClassMember, { min: 0, max: 100 }, ALLOWDUPS),
  relations: vv.array(vv_ClassRelation, { min: 0, max: 100 }, ALLOWDUPS),
}), (value): boolean => value.state !== 'delegate' || value.methods.length === 1 && value.methods[0]?.name instanceof EmptyMemberName && value.methods[0].overloads.length > 0 && value.relations.length === 0); }
type Vv_ClassUpdateSchemaT = ReturnType<typeof buildVv_ClassUpdate>;
const vv_ClassUpdate: Vv_ClassUpdateSchemaT = buildVv_ClassUpdate();
function buildVv_ClassUpdateBatch() { return vv.object({
  origin: vv_ClassOrigin,
  classes: vv.array(vv_ClassUpdate, { min: 1, max: 500 }, UNIQUE, classUpdateNameKey),
}); }
type Vv_ClassUpdateBatchSchemaT = ReturnType<typeof buildVv_ClassUpdateBatch>;
const vv_ClassUpdateBatch: Vv_ClassUpdateBatchSchemaT = buildVv_ClassUpdateBatch();

function classUpdateNameKey(value: Infer<typeof vv_ClassUpdate>): string {
  return value.name.exposeUnchecked();
}

function exposeCompositeType(value: CompositeTypeValueT): CompositeTypeT {
  if (value instanceof TypeExpression) return value.exposeUnchecked();
  if (Array.isArray(value)) return value.map((item: StringLiteral): string => item.exposeUnchecked());

  const result: JsonMap<string, CompositeTypeT> = new JsonMap<string, CompositeTypeT>();
  for (const [key, nested] of value.entries()) result.set(key.exposeUnchecked(), exposeCompositeType(nested));
  return result;
}

function exposeFieldType(value: Infer<typeof vv_FieldType>): FieldType {
  const arg: string = typeof value.arg === 'string' ? value.arg : value.arg.exposeUnchecked();
  const result: FieldType = { arg, t: exposeCompositeType(value.t) };
  if (value.mutability) result.mutability = value.mutability;
  return result;
}

function exposeTestUpdate(item: Infer<typeof vv_TestUpdateBatch>[number]): TestDetails {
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

function exposeTestUpdateBatch(value: Infer<typeof vv_TestUpdateBatch>): TestDetails[] {
  return value.map(exposeTestUpdate);
}

function exposeOverloadUpdate(overload: Infer<typeof vv_ClassUpdate>['methods'][number]['overloads'][number]): OverloadUpdate {
  const item: ClassUpdate['methods'][number]['overloads'][number] = { args: overload.args.map(exposeFieldType) };
  if (overload.modifies !== undefined) item.modifies = overload.modifies.exposeUnchecked();
  return item;
}

function exposeClassMemberUpdate(member: Infer<typeof vv_ClassUpdate>['methods'][number]): MemberUpdate {
  const result: ClassUpdate['methods'][number] = {
    name: member.name.exposeUnchecked(),
    overloads: member.overloads.map(exposeOverloadUpdate),
  };
  if (member.modifies !== undefined) result.modifies = member.modifies.exposeUnchecked();
  return result;
}

function exposeClassRelationUpdate(relation: Infer<typeof vv_ClassUpdate>['relations'][number]): RelationUpdate {
  const result: ClassUpdate['relations'][number] = {
    kind: relation.kind,
    name: typeof relation.name === 'string' ? relation.name : relation.name.exposeUnchecked(),
    target: relation.target.exposeUnchecked(),
    many: relation.many,
  };
  if (relation.member) result.member = relation.member.exposeUnchecked();
  if (relation.modifies !== undefined) result.modifies = typeof relation.modifies === 'string' ? relation.modifies : relation.modifies.exposeUnchecked();
  return result;
}

function exposeClassUpdate(value: Infer<typeof vv_ClassUpdate>): ClassUpdate {
  const result: ClassUpdate = {
    name: value.name.exposeUnchecked(),
    component: value.component === '' ? '' : value.component.exposeUnchecked(),
    methods: value.methods.map(exposeClassMemberUpdate),
    relations: value.relations.map(exposeClassRelationUpdate),
  };
  if (value.renameOf !== undefined) result.renameOf = value.renameOf.exposeUnchecked();
  if (value.state) result.state = value.state;
  if (value.aliasType !== undefined) result.aliasType = exposeCompositeType(value.aliasType);
  if (value.usage) result.usage = value.usage;
  if (value.sourceFile !== undefined) result.sourceFile = value.sourceFile.exposeUnchecked();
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
  protected normalizeOrUndefine(value: number): number | undefined { return Number.isInteger(value) ? value : undefined; }
  protected validityDescription(): string { return 'Must be an integer from 0 to 999.'; }
}
function buildVv_RevisionRequest() { return vv.object({ howFarBack: vv.number(RevisionDistance) }); }
type Vv_RevisionRequestSchemaT = ReturnType<typeof buildVv_RevisionRequest>;
const vv_RevisionRequest: Vv_RevisionRequestSchemaT = buildVv_RevisionRequest();
function buildVv_ClassHistoryRequest() {
  return vv.object({
    classNames: vv.array(vv_CodingIdentifier, { min: 1, max: 100 }, ALLOWDUPS),
  });
}
type Vv_ClassHistoryRequestSchemaT = ReturnType<typeof buildVv_ClassHistoryRequest>;
const vv_ClassHistoryRequest: Vv_ClassHistoryRequestSchemaT = buildVv_ClassHistoryRequest();

class DuplicateClassError extends Error {}

type ErrorMiddlewareT = (
  error: unknown,
  request: unknown,
  response: Parameters<Parameters<ReturnType<typeof express>['get']>[2]>[1],
  next: (error: unknown) => void) => void;

type ProjectRequestT = Omit<Request, 'params'> & { readonly params: Infer<typeof vv_ProjectName> };
interface GetClassesQuery {
  readonly component: Infer<typeof vv_ComponentFilter>;
}
type GetClassesRequestT = Omit<Request, 'params' | 'query'> & {
  readonly params: Infer<typeof vv_ProjectName>;
  readonly query: GetClassesQuery;
};
type ProjectBodyRequestT<BodyT> = Omit<Request, 'params' | 'body'> & {
  readonly params: Infer<typeof vv_ProjectName>;
  readonly body: BodyT;
};

/**
 * The current snapshot retains per-member provenance so `getClassesHistory`
 * can reconstruct the selected class's history.  `getClasses` is deliberately
 * an inventory endpoint: its class entries must remain the public ClassDetails
 * shape, while the one project-wide latest delta is exposed as `lastChange`.
 */
function classMemberFromCurrent(member: CurrentClass['methods'][number]): ClassMember {
  return {
    name: member.name,
    overloads: member.overloads.map((overload) : ArgsListT => overload.args),
  };
}

function classRelationFromCurrent(relation: CurrentClass['relations'][number]): ClassDetails['relations'][number] {
  const result: ClassDetails['relations'][number] = {
    kind: relation.kind,
    name: relation.name,
    target: relation.target,
    many: relation.many,
  };
  if (typeof relation.member === 'string') result.member = relation.member;
  return result;
}

function classDetailsFromCurrent(value: CurrentClass): ClassDetails {
  const result: ClassDetails = parseClassDetails({
    name: value.name,
    component: value.component,
    methods: value.methods.map(classMemberFromCurrent),
    relations: value.relations.map(classRelationFromCurrent),
    ...(value.state ? { state: value.state } : {}),
    ...(value.aliasType !== undefined ? { aliasType: value.aliasType } : {}),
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

interface ClassDetailsRequest extends ProjectRequestT {
  readonly body: { readonly classNames: CodingIdentifier[]; };
}

async function getClassDetailsHandler(repository: ClassRepository & TestInventoryRepository, request: ClassDetailsRequest, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const names: string[] = request.body.classNames.map((className: CodingIdentifier) : string => className.exposeUnchecked());
  const details: ClassDetails[] = await repository.getDetails(projectName, names);
  response.json(details);
}

async function getClassesHandler(repository: ClassRepository & TestInventoryRepository, request: GetClassesRequestT, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  let classes: ClassDetails[];
  if (request.query.component === '*') classes = await classDetailsForProject(repository, projectName);
  else if (request.query.component === '') classes = await classDetailsForProject(repository, projectName, '');
  else classes = await classDetailsForProject(repository, projectName, request.query.component.exposeUnchecked());
  const result: GetClassesResponse = { classes };
  const lastChange: DatabaseClassChange | undefined = await repository.getLastClassChange(projectName);
  if (lastChange) {
    const componentFilter: string = request.query.component === '*' ? '*' : request.query.component === '' ? '' : request.query.component.exposeUnchecked();
    result.lastChange = componentFilter === '*' ? lastChange : lastClassChangeForComponent(lastChange, componentFilter, classes);
  }
  response.json(result);
}

function lastClassChangeForComponent(change: DatabaseClassChange, component: string, classes: readonly ClassDetails[]): DatabaseClassChange {
  if (!change.classes) return change;
  const currentClassNames: Set<string> = new Set(classes.map((item: ClassDetails) : string => item.name));
  const relevantClasses: DatabaseClassChange['classes'] = change.classes.filter((delta) =>
    currentClassNames.has(delta.name)
      || delta.renameOf !== undefined && currentClassNames.has(delta.renameOf)
      || delta.changes.some((item) => item.kind === 'component' && (item.before === component || item.after === component)));
  return { ...change, classes: relevantClasses };
}

async function classDetailsForProject(repository: ClassRepository & TestInventoryRepository, projectName: string, component?: string): Promise<ClassDetails[]> {
  const current: CurrentClass[] = await repository.getClassSnapshots(projectName, component);
  const names: Set<string> = new Set(current.map((item: CurrentClass) : string => item.name));
  const unversionedSeeds: ClassDetails[] = (await repository.getClasses(projectName, component)).filter((item: ClassDetails) : unknown => !names.has(item.name));
  const exposed: ClassDetails[] = current.map(classDetailsFromCurrent);
  return [...unversionedSeeds, ...exposed].sort((left, right) => left.name.localeCompare(right.name));
}

async function getComponentsHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectRequestT, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const classes: ClassDetails[] = await classDetailsForProject(repository, projectName);
  const componentNames: Set<string> = new Set<string>();
  for (const item of classes) {
    if (item.state === 'deleted') continue;
    componentNames.add(item.component === '' ? '' : item.component.exposeUnchecked());
  }
  response.json(Array.from(componentNames).sort((left: string, right: string) => left.localeCompare(right)));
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

async function getClassesHistoryHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectBodyRequestT<Infer<typeof vv_ClassHistoryRequest>>, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const history: ClassHistory[] = await repository.getClassHistory(projectName, request.body.classNames.map((item) : string => item.exposeUnchecked()));
  response.json(history.map(classHistoryResponse));
}

async function getRevisionIdsHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectBodyRequestT<Infer<typeof vv_RevisionRequest>>, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  response.json(await repository.getRevisionIds(projectName, request.body.howFarBack.exposeUnchecked()));
}

async function updateClassesHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectBodyRequestT<Infer<typeof vv_ClassUpdateBatch>>, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  logValueShape('Validated /api/updateClasses body shape', request.body);
  const batch: Infer<typeof vv_ClassUpdateBatch> = request.body;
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

function testSummary(item: TestRecord): Infer<typeof vv_TestSummary> {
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

async function getTestHistoryHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectBodyRequestT<Infer<typeof vv_TestIdentifierList>>, response: Response): Promise<void> {
  const projectName: string = request.params.projectName.exposeUnchecked();
  const identifiers: TestIdentifier[] = request.body.map((item) : { group: string; name: string; } => ({
    group: item.group.exposeUnchecked(),
    name: item.name.exposeUnchecked(),
  }));
  response.json((await repository.getHistory(projectName, identifiers)).map((item) : unknown => vv_TestHistory.parse(item)));
}

async function updateTestsHandler(repository: ClassRepository & TestInventoryRepository, request: ProjectBodyRequestT<Infer<typeof vv_TestUpdateBatch>>, response: Response): Promise<void> {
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
  app.get('/api/:projectName/getComponents', {
    params: vv_ProjectName,
  }, (request, response) : Promise<void> => getComponentsHandler(repository, request, response));
  app.post('/api/:projectName/classesDetails', {
    params: vv_ProjectName,
    body: vv.object({
      classNames: vv.array(vv_CodingIdentifier, { min: 1, max: 100 }, UNIQUE) }) }, async (request, response) : Promise<void> => {
    await getClassDetailsHandler(repository, request, response);
  });
  app.get('/api/:projectName/getClasses', {
    params: vv_ProjectName,
    query: vv.object({ component: vv_ComponentFilter }),
  }, (request, response) : Promise<void> => getClassesHandler(repository, request, response));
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
