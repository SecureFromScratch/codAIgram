import { ALLOWDUPS, vv, type Infer, type VvSafeParseResult, type VvSchema } from '@untrust/vv/zod';
import { isCompositeType, isFieldType } from '@codaigram/shared/class-types';
import type { CompositeTypeT, FieldType } from '@codaigram/shared/class-types';
import type { ClassRevision, CurrentClass } from './class-revision.js';
import { logAndThrow, logStorageValidationIssues } from './server_utils.js';
import { StorageError } from './storage-error.js';
import { ERROR_CODES } from './error-codes.js';
import { isPrintableCompositeTypeText, MEMBER_NAME, VERSION_TAG } from './class-storage-values.js';

function isBoundedComposite(value: unknown, depth: number): boolean {
  if (typeof value === 'string') return isPrintableCompositeTypeText(value);
  if (Array.isArray(value)) return value.length <= 100 && value.every((item: unknown) : unknown => typeof item === 'string' && isPrintableCompositeTypeText(item));
  if (!value || typeof value !== 'object' || depth >= 20) return false;
  const entries: [unknown, unknown][] = value instanceof Map ? Array.from(value.entries()) : Object.entries(value);
  return entries.length <= 100 && entries.every(([name, item]: [unknown, unknown]) : unknown => typeof name === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && isBoundedComposite(item, depth + 1));
}

function printableText(minimum: number, maximum: number, pattern: RegExp): VvSchema<string> {
  return vv.guard((value: unknown): value is string => typeof value === 'string'
    && value.length >= minimum && value.length <= maximum && pattern.test(value), 'Invalid stored text.');
}

function originDto() { return vv.object({
  kind: vv.enum(['scan', 'ai', 'user']),
  name: printableText(1, 100, /^[^\x00-\x1f\x7f]+$/u),
  version: VERSION_TAG,
}); }
const ORIGIN_DTO: ReturnType<typeof originDto> = originDto();
const FIELD_DTO = vv.guard((input: unknown): input is FieldType => isFieldType(input)
  && typeof input === 'object' && input !== null && 'arg' in input && typeof input.arg === 'string'
  && input.arg.length <= 100 && /^(?:\+[A-Z]+|[A-Za-z_][A-Za-z0-9_]*)$/.test(input.arg)
  && 't' in input && isBoundedComposite(input.t, 0), 'Invalid stored field.');
function argsDto() { return vv.refine(vv.array(FIELD_DTO, { min: 0, max: 100 }, ALLOWDUPS),
  (args: FieldType[]): boolean => args.every((field: FieldType, index: number): boolean => field.arg !== '+RET' || index === 0),
  'Return type must be the first field.'); }
const ARGS_DTO: ReturnType<typeof argsDto> = argsDto();
const STORED_MEMBER_NAME = vv.union([MEMBER_NAME, vv.enum([''])]);
const RETURN_TYPE_DTO = vv.guard((input: unknown): input is CompositeTypeT => isCompositeType(input)
  && isBoundedComposite(input, 0), 'Invalid stored delegate return type.');
function storedOverloadDto() { return vv.object({
  args: ARGS_DTO,
  origin: ORIGIN_DTO,
  changedAt: printableText(1, 100, /^[\s\S]+$/).default('unknown'),
}); }
const STORED_OVERLOAD_DTO: ReturnType<typeof storedOverloadDto> = storedOverloadDto();
function storedMemberDto() { return vv.object({
  name: STORED_MEMBER_NAME,
  overloads: vv.array(STORED_OVERLOAD_DTO, { min: 0, max: 100 }, ALLOWDUPS),
  origin: ORIGIN_DTO,
  changedAt: printableText(1, 100, /^[\s\S]+$/).default('unknown'),
}); }
const STORED_MEMBER_DTO: ReturnType<typeof storedMemberDto> = storedMemberDto();
function storedRelationDto() { return vv.object({
  kind: vv.enum(['OWNS', 'REF', 'UNK']),
  name: printableText(0, 100, /^(?:[A-Za-z_][A-Za-z0-9_]*)?$/),
  member: printableText(1, 100, /^[A-Za-z_][A-Za-z0-9_]*$/).optional(),
  target: printableText(1, 100, /^[A-Za-z_][A-Za-z0-9_]*$/),
  many: vv.boolean(),
  origin: ORIGIN_DTO,
  changedAt: printableText(1, 100, /^[\s\S]+$/).default('unknown'),
}); }
const STORED_RELATION_DTO: ReturnType<typeof storedRelationDto> = storedRelationDto();
function storedClassDto() { return vv.refine(vv.object({
  name: printableText(1, 100, /^[A-Za-z_][A-Za-z0-9_]*$/),
  component: printableText(0, 200, /^(?:[A-Za-z0-9][A-Za-z0-9_.-]{0,199})?$/u).default(''),
  nonCryptoGuid: printableText(36, 36, /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i).optional(),
  usage: vv.enum(['ex', 'dto']).optional(),
  sourceFile: printableText(1, 1024, /^[^\x00-\x1f\x7f]+$/u).optional(),
  modifiedAt: printableText(20, 30, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/u).optional(),
  methods: vv.array(STORED_MEMBER_DTO, { min: 0, max: 100 }, ALLOWDUPS),
  relations: vv.array(STORED_RELATION_DTO, { min: 0, max: 100 }, ALLOWDUPS),
  state: vv.enum(['partial', 'deleted', 'delegate', 'union', 'alias', 'module']).optional(),
  aliasType: RETURN_TYPE_DTO.optional(),
}), (value): boolean => value.state === 'delegate'
  ? value.methods.length === 1 && value.methods[0]?.name === '' && value.methods[0].overloads.length > 0 && value.relations.length === 0
  : value.methods.every((member): boolean => member.name !== ''), 'Stored class member names must match the class state.'); }
const STORED_CLASS_DTO: ReturnType<typeof storedClassDto> = storedClassDto();
function revisionOverloadDto() { return vv.object({ args: ARGS_DTO }); }
const REVISION_OVERLOAD_DTO: ReturnType<typeof revisionOverloadDto> = revisionOverloadDto();
function revisionMemberDto() { return vv.object({
  name: STORED_MEMBER_NAME,
  overloads: vv.array(REVISION_OVERLOAD_DTO, { min: 0, max: 100 }, ALLOWDUPS),
}); }
const REVISION_MEMBER_DTO: ReturnType<typeof revisionMemberDto> = revisionMemberDto();
function revisionRelationDto() { return vv.object({
  kind: vv.enum(['OWNS', 'REF', 'UNK']),
  name: printableText(0, 100, /^(?:[A-Za-z_][A-Za-z0-9_]*)?$/),
  member: printableText(1, 100, /^[A-Za-z_][A-Za-z0-9_]*$/).optional(),
  target: printableText(1, 100, /^[A-Za-z_][A-Za-z0-9_]*$/),
  many: vv.boolean(),
}); }
const REVISION_RELATION_DTO: ReturnType<typeof revisionRelationDto> = revisionRelationDto();
function revisionRenameDto() { return vv.object({
  from: printableText(0, 100000, /^[\s\S]*$/),
  to: printableText(0, 100000, /^[\s\S]*$/),
}); }
const REVISION_RENAME_DTO: ReturnType<typeof revisionRenameDto> = revisionRenameDto();
function classChangeDto() { return vv.object({
  kind: vv.enum(['class']),
  before: vv.enum(['partial', 'deleted', 'delegate', 'union', 'alias', 'module', 'complete']),
  after: vv.enum(['partial', 'deleted', 'delegate', 'union', 'alias', 'module', 'complete']),
}); }
const CLASS_CHANGE_DTO: ReturnType<typeof classChangeDto> = classChangeDto();
function componentChangeDto() { return vv.object({
  kind: vv.enum(['component']),
  before: printableText(0, 100, /^(?:[A-Za-z_][A-Za-z0-9_]{0,99})?$/),
  after: printableText(0, 100, /^(?:[A-Za-z_][A-Za-z0-9_]{0,99})?$/),
}); }
const COMPONENT_CHANGE_DTO: ReturnType<typeof componentChangeDto> = componentChangeDto();
function usageChangeDto() { return vv.object({
  kind: vv.enum(['usage']),
  before: vv.enum(['ex', 'dto', 'none']),
  after: vv.enum(['ex', 'dto', 'none']),
}); }
const USAGE_CHANGE_DTO: ReturnType<typeof usageChangeDto> = usageChangeDto();
function sourceMetadataDto() { return vv.object({
  sourceFile: printableText(0, 1024, /^[\s\S]*$/),
  modifiedAt: printableText(0, 100, /^[\s\S]*$/),
}); }
const SOURCE_METADATA_DTO: ReturnType<typeof sourceMetadataDto> = sourceMetadataDto();
function sourceChangeDto() { return vv.object({
  kind: vv.enum(['source']),
  before: SOURCE_METADATA_DTO,
  after: SOURCE_METADATA_DTO,
}); }
const SOURCE_CHANGE_DTO: ReturnType<typeof sourceChangeDto> = sourceChangeDto();
function classRenameDto() { return vv.object({
  kind: vv.enum(['rename']),
  before: printableText(1, 100, /^[A-Za-z_][A-Za-z0-9_]*$/),
  after: printableText(1, 100, /^[A-Za-z_][A-Za-z0-9_]*$/),
}); }
const CLASS_RENAME_DTO: ReturnType<typeof classRenameDto> = classRenameDto();
function memberChangeDto() { return vv.object({
  kind: vv.enum(['member']),
  before: vv.union([REVISION_MEMBER_DTO, vv.enum(['absent'])]),
  after: vv.union([REVISION_MEMBER_DTO, vv.enum(['absent'])]),
  overloadRenames: vv.array(REVISION_RENAME_DTO, { min: 0, max: 100 }, ALLOWDUPS),
}); }
const MEMBER_CHANGE_DTO: ReturnType<typeof memberChangeDto> = memberChangeDto();
function relationChangeDto() { return vv.object({
  kind: vv.enum(['relation']),
  before: vv.union([REVISION_RELATION_DTO, vv.enum(['absent'])]),
  after: vv.union([REVISION_RELATION_DTO, vv.enum(['absent'])]),
}); }
const RELATION_CHANGE_DTO: ReturnType<typeof relationChangeDto> = relationChangeDto();
function changeDto() { return vv.union([CLASS_CHANGE_DTO, COMPONENT_CHANGE_DTO, CLASS_RENAME_DTO, USAGE_CHANGE_DTO, SOURCE_CHANGE_DTO, MEMBER_CHANGE_DTO, RELATION_CHANGE_DTO]); }
const CHANGE_DTO: ReturnType<typeof changeDto> = changeDto();
function classRevisionFromInput(value: Infer<typeof REVISION_BASE_DTO>): ClassRevision {
  const result: ClassRevision = {
    origin: value.origin,
    when: value.when,
    changes: value.changes,
  };
  if (value.nonCryptoGuid) result.nonCryptoGuid = value.nonCryptoGuid;
  return result;
}

function revisionBaseDto() { return vv.object({
  nonCryptoGuid: printableText(36, 36, /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i).optional(),
  origin: ORIGIN_DTO,
  when: printableText(1, 100, /^[\s\S]+$/).default('unknown'),
  changes: vv.array(CHANGE_DTO, { min: 0, max: 201 }, ALLOWDUPS),
}); }
const REVISION_BASE_DTO: ReturnType<typeof revisionBaseDto> = revisionBaseDto();
const REVISION_DTO = vv.transform(REVISION_BASE_DTO, classRevisionFromInput);
const REVISION_ENVELOPE_DTO = vv.object({
  ordinal: vv.guard((value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0, 'Invalid revision ordinal.'),
  value: REVISION_DTO,
});

export function parseStoredClassSnapshot(input: unknown, documentId: string = ''): CurrentClass {
  const parsed: VvSafeParseResult<Infer<typeof STORED_CLASS_DTO>> = STORED_CLASS_DTO.safeParse(input);
  if (!parsed.success) {
    logStorageValidationIssues('class snapshot', parsed.error.issues, documentId);
    return logAndThrow(new Error('Stored class snapshot is invalid.'));
  }
  const currentClassSnapshot: CurrentClass = {
    name: parsed.data.name,
    component: parsed.data.component,
    methods: parsed.data.methods,
    relations: parsed.data.relations,
  };
  if (parsed.data.usage) currentClassSnapshot.usage = parsed.data.usage;
  if (parsed.data.state) currentClassSnapshot.state = parsed.data.state;
  if (parsed.data.aliasType !== undefined) currentClassSnapshot.aliasType = parsed.data.aliasType;
  if (parsed.data.nonCryptoGuid) currentClassSnapshot.nonCryptoGuid = parsed.data.nonCryptoGuid;
  if (parsed.data.sourceFile) currentClassSnapshot.sourceFile = parsed.data.sourceFile;
  if (parsed.data.modifiedAt) currentClassSnapshot.modifiedAt = parsed.data.modifiedAt;
  return currentClassSnapshot;
}

export function parseStoredClassRevision(input: unknown, documentId: string = ''): ClassRevision {
  const parsed: VvSafeParseResult<ClassRevision> = REVISION_DTO.safeParse(input);
  if (!parsed.success) {
    logStorageValidationIssues('class revision', parsed.error.issues, documentId);
    return logAndThrow(new StorageError(ERROR_CODES.CLASS_REVISION_INVALID, 'Stored class revision is invalid.'));
  }
  return parsed.data;
}

export function parseStoredClassRevisionEnvelope(input: unknown, documentId: string = ''): { ordinal: number; value: ClassRevision } {
  const parsed: VvSafeParseResult<Infer<typeof REVISION_ENVELOPE_DTO>> = REVISION_ENVELOPE_DTO.safeParse(input);
  if (!parsed.success) {
    logStorageValidationIssues('class history entry', parsed.error.issues, documentId);
    return logAndThrow(new StorageError(ERROR_CODES.CLASS_REVISION_INVALID, 'Stored class history entry is invalid.'));
  }
  return parsed.data;
}
