import { ALLOWDUPS, vv, type VVInfer, type VvSafeParseResultT, type VvSchema } from '@untrust/vv/zod';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import { ActorName } from '@codaigram/shared/actor-name';
import { validateExposedCompositeType, vv_ClassCallable, vv_ClassDetailsBase, vv_ClassMember, vv_ClassMemberField, vv_ClassMethodCall, vv_ClassRelation, vv_MethodArguments, vv_PseudoArgForField } from '@codaigram/shared/class-types';
import type { ClassMemberT, ClassRelationT, CompositeTypeValueT, FieldType } from '@codaigram/shared/class-types';
import { vv_ComponentName, vv_SourcePathOrEmpty } from '@codaigram/shared/file-and-path';
import { IsoDateTime, vv_IsoDateTimeOrEmpty } from '@codaigram/shared/iso-date-time';
import type { ClassChangeT, ClassRevision, CurrentClass, CurrentRelation, MemberUpdate, RelationUpdate } from './class-revision.js';
import { logAndThrow, logStorageValidationIssues } from './server_utils.js';
import { StorageError } from './storage-error.js';
import { ERROR_CODES } from './error-codes.js';
import { Ordinal, OverloadSignature, VersionTag, vv_ClassGuid } from './class-storage-values.js';

const vv_IsoDateTimeOrUnknown = vv.union([
    vv.enum(['unknown']),
    IsoDateTime,
  ]).default('unknown');

const vv_Origin = vv.object({
  kind: vv.enum(['scan', 'ai', 'user']),
  name: ActorName,
  version: VersionTag,
});
const vv_StoredFieldOverload = vv.object({
  args: vv.array(vv_PseudoArgForField, { min: 1, max: 1 }, ALLOWDUPS),
  origin: vv_Origin,
  changedAt: vv_IsoDateTimeOrUnknown,
});
const vv_StoredMethodOverload = vv.object({
  args: vv_MethodArguments,
  origin: vv_Origin,
  changedAt: vv_IsoDateTimeOrUnknown,
});
type StoredOverloadT = VVInfer<typeof vv_StoredFieldOverload> | VVInfer<typeof vv_StoredMethodOverload>;
const vv_StoredMemberField = vv_ClassMemberField.extend({
  overloads: vv.array(vv_StoredFieldOverload, { min: 1, max: 1 }, ALLOWDUPS),
  origin: vv_Origin,
  changedAt: vv_IsoDateTimeOrUnknown,
});
const vv_StoredMemberMethodCall = vv_ClassMethodCall.extend({
  overloads: vv.array(vv_StoredMethodOverload, { min: 0, max: 100 }, ALLOWDUPS),
  origin: vv_Origin,
  changedAt: vv_IsoDateTimeOrUnknown,
});
const vv_StoredMemberCallable = vv_ClassCallable.extend({
  overloads: vv.array(vv_StoredMethodOverload, { min: 1, max: 100 }, ALLOWDUPS),
  origin: vv_Origin,
  changedAt: vv_IsoDateTimeOrUnknown,
});
const vv_StoredMember = vv.union([vv_StoredMemberField, vv_StoredMemberMethodCall, vv_StoredMemberCallable]);
const vv_StoredRelation = vv_ClassRelation.extend({
  origin: vv_Origin,
  changedAt: vv_IsoDateTimeOrUnknown,
});

const vv_StoredClassSnapshot = vv.refine(vv_ClassDetailsBase.extend({
  nonCryptoGuid: vv_ClassGuid.optional(),
  methods: vv.array(vv_StoredMember, { min: 0, max: 100 }, ALLOWDUPS),
  relations: vv.array(vv_StoredRelation, { min: 0, max: 100 }, ALLOWDUPS),
}), (value): boolean => value.state === 'delegate'
  ? value.methods.length === 1 && value.methods[0]?.name === '' && value.methods[0].overloads.length > 0 && value.relations.length === 0
  : value.methods.every((member): boolean => member.name !== ''), 'Stored class member names must match the class state.');
export type StoredClassSnapshotT = VVInfer<typeof vv_StoredClassSnapshot>;

const vv_RevisionRename = vv.object({ from: OverloadSignature, to: OverloadSignature });
const vv_ClassStateChange = vv.object({
  kind: vv.enum(['class']),
  before: vv.enum(['partial', 'deleted', 'delegate', 'union', 'alias', 'module', 'complete']),
  after: vv.enum(['partial', 'deleted', 'delegate', 'union', 'alias', 'module', 'complete']),
});
const vv_ComponentChange = vv.object({
  kind: vv.enum(['component']),
  before: vv_ComponentName,
  after: vv_ComponentName,
});
const vv_UsageChange = vv.object({
  kind: vv.enum(['usage']),
  before: vv.enum(['ex', 'dto', 'none']),
  after: vv.enum(['ex', 'dto', 'none']),
});
const vv_SourceMetadata = vv.object({
  sourceFile: vv_SourcePathOrEmpty,
  modifiedAt: vv_IsoDateTimeOrEmpty,
});
const vv_SourceChange = vv.object({
  kind: vv.enum(['source']),
  before: vv_SourceMetadata,
  after: vv_SourceMetadata,
});
const vv_ClassRename = vv.object({
  kind: vv.enum(['rename']),
  before: CodingIdentifier,
  after: CodingIdentifier,
});
const vv_MemberChange = vv.object({
  kind: vv.enum(['member']),
  before: vv.union([vv_ClassMember, vv.enum(['absent'])]),
  after: vv.union([vv_ClassMember, vv.enum(['absent'])]),
  overloadRenames: vv.array(vv_RevisionRename, { min: 0, max: 100 }, ALLOWDUPS),
});
const vv_RelationChange = vv.object({
  kind: vv.enum(['relation']),
  before: vv.union([vv_ClassRelation, vv.enum(['absent'])]),
  after: vv.union([vv_ClassRelation, vv.enum(['absent'])]),
});
const vv_ClassChangeUnion = vv.union([vv_ClassStateChange, vv_ComponentChange, vv_ClassRename, vv_UsageChange, vv_SourceChange, vv_MemberChange, vv_RelationChange]);
function exposeRevisionField(field: { arg: string | CodingIdentifier; t: CompositeTypeValueT }): FieldType {
  return {
    arg: field.arg instanceof CodingIdentifier ? field.arg.exposeUnchecked() : field.arg,
    t: validateExposedCompositeType(field.t, logAndThrow),
  };
}

function exposeRevisionMember(member: ClassMemberT): MemberUpdate {
  return {
    name: member.name === '' ? '' : member.name.exposeUnchecked(),
    overloads: member.overloads.map((overload): MemberUpdate['overloads'][number] => ({ args: overload.args.map(exposeRevisionField) })),
  };
}

function classChangeFromInput(change: VVInfer<typeof vv_ClassChangeUnion>): ClassChangeT {
    if (change.kind === 'source') {
      const exposeSourcePath = (path: VVInfer<typeof vv_SourcePathOrEmpty>): string => path === '' ? '' : path.exposeUnchecked();
      const exposeDateTime = (value: VVInfer<typeof vv_IsoDateTimeOrEmpty>): string => value === '' ? '' : value.exposeUnchecked();
      return {
        kind: 'source',
        before: {
          sourceFile: exposeSourcePath(change.before.sourceFile),
          modifiedAt: exposeDateTime(change.before.modifiedAt),
        },
        after: {
          sourceFile: exposeSourcePath(change.after.sourceFile),
          modifiedAt: exposeDateTime(change.after.modifiedAt),
        },
      };
    }
    if (change.kind === 'member') {
      return {
        kind: 'member',
        before: change.before === 'absent' ? 'absent' : exposeRevisionMember(change.before),
        after: change.after === 'absent' ? 'absent' : exposeRevisionMember(change.after),
        overloadRenames: change.overloadRenames.map((rename): { from: string; to: string } => ({
          from: rename.from.exposeUnchecked(),
          to: rename.to.exposeUnchecked(),
        })),
      };
    }
    if (change.kind === 'component') {
      return {
        kind: 'component',
        before: change.before === '' ? '' : change.before.exposeUnchecked(),
        after: change.after === '' ? '' : change.after.exposeUnchecked(),
      };
    }
    if (change.kind === 'rename') {
      return {
        kind: 'rename',
        before: change.before.exposeUnchecked(),
        after: change.after.exposeUnchecked(),
      };
    }
    if (change.kind === 'relation') {
      return {
        kind: 'relation',
        before: change.before === 'absent' ? 'absent' : exposeRevisionRelation(change.before),
        after: change.after === 'absent' ? 'absent' : exposeRevisionRelation(change.after),
      };
    }
    return change;
}

function classRevisionFromInput(value: VVInfer<typeof vv_ClassRevisionBase>): ClassRevision {
  const changes: ClassChangeT[] = value.changes.map(classChangeFromInput);
  const result: ClassRevision = {
    origin: exposeOrigin(value.origin),
    when: exposeIsoDateTimeOrUnknown(value.when),
    changes,
  };
  if (value.nonCryptoGuid) result.nonCryptoGuid = value.nonCryptoGuid.exposeUnchecked();
  return result;
}

function exposeOrigin(origin: VVInfer<typeof vv_Origin>): ClassRevision['origin'] {
  return {
    kind: origin.kind,
    name: origin.name.exposeUnchecked(),
    version: origin.version.exposeUnchecked(),
  };
}

function exposeIsoDateTimeOrUnknown(value: VVInfer<typeof vv_IsoDateTimeOrUnknown>): string {
  return value === 'unknown' ? value : value.exposeUnchecked();
}

function exposeRevisionRelation(relation: ClassRelationT): RelationUpdate {
  const exposedRelation: RelationUpdate = {
    kind: relation.kind,
    name: relation.name === '' ? '' : relation.name.exposeUnchecked(),
    target: relation.target.exposeUnchecked(),
    many: relation.many,
  };
  if (relation.member !== undefined) exposedRelation.member = relation.member.exposeUnchecked();
  return exposedRelation;
}

function exposeStoredOverload(overload: StoredOverloadT): CurrentClass['methods'][number]['overloads'][number] {
  return {
    args: overload.args.map(exposeRevisionField),
    origin: exposeOrigin(overload.origin),
    changedAt: exposeIsoDateTimeOrUnknown(overload.changedAt),
  };
}

function exposeStoredMember(member: VVInfer<typeof vv_StoredMember>): CurrentClass['methods'][number] {
  return {
    name: member.name === '' ? '' : member.name.exposeUnchecked(),
    overloads: member.overloads.map(exposeStoredOverload),
    origin: exposeOrigin(member.origin),
    changedAt: exposeIsoDateTimeOrUnknown(member.changedAt),
  };
}

function exposeStoredRelation(relation: VVInfer<typeof vv_StoredRelation>): CurrentClass['relations'][number] {
  const exposedRelation: CurrentClass['relations'][number] = {
    kind: relation.kind,
    name: relation.name === '' ? '' : relation.name.exposeUnchecked(),
    target: relation.target.exposeUnchecked(),
    many: relation.many,
    origin: exposeOrigin(relation.origin),
    changedAt: exposeIsoDateTimeOrUnknown(relation.changedAt),
  };
  if (relation.member !== undefined) exposedRelation.member = relation.member.exposeUnchecked();
  return exposedRelation;
}

const vv_ClassRevisionBase = vv.object({
  nonCryptoGuid: vv_ClassGuid.optional(),
  origin: vv_Origin,
  when: vv_IsoDateTimeOrUnknown,
  changes: vv.array(vv_ClassChangeUnion, { min: 0, max: 201 }, ALLOWDUPS),
});
const vv_ClassRevisionSchema = vv.transform(vv_ClassRevisionBase, classRevisionFromInput);
const vv_ClassRevisionEnvelope = vv.object({
  ordinal: vv.number(Ordinal),
  value: vv_ClassRevisionSchema,
});

export function parseStoredClassSnapshot(input: unknown, documentId: string = ''): StoredClassSnapshotT {
  const parsed: VvSafeParseResultT<VVInfer<typeof vv_StoredClassSnapshot>> = vv_StoredClassSnapshot.safeParse(input);
  if (!parsed.success) {
    logStorageValidationIssues('class snapshot', parsed.error.issues, documentId);
    return logAndThrow(new Error('Stored class snapshot is invalid.'));
  }
  return parsed.data;
}

export function reduceStoredClassSnapshot(input: StoredClassSnapshotT, documentId: string = ''): CurrentClass {
  const currentClassSnapshot: CurrentClass = {
    name: input.name.exposeUnchecked(),
    component: input.component === '' ? '' : input.component.exposeUnchecked(),
    methods: input.methods.map(exposeStoredMember),
    relations: input.relations.map(exposeStoredRelation),
  };
  if (input.usage) currentClassSnapshot.usage = input.usage;
  if (input.state) currentClassSnapshot.state = input.state;
  if (input.aliasType !== undefined) currentClassSnapshot.aliasType = validateExposedCompositeType(input.aliasType, logAndThrow);
  if (input.nonCryptoGuid) currentClassSnapshot.nonCryptoGuid = input.nonCryptoGuid.exposeUnchecked();
  if (input.sourceFile) currentClassSnapshot.sourceFile = input.sourceFile.exposeUnchecked();
  if (input.modifiedAt) currentClassSnapshot.modifiedAt = input.modifiedAt.exposeUnchecked();
  return currentClassSnapshot;
}

export function parseStoredClassRevision(input: unknown, documentId: string = ''): ClassRevision {
  const parsed: VvSafeParseResultT<ClassRevision> = vv_ClassRevisionSchema.safeParse(input);
  if (!parsed.success) {
    logStorageValidationIssues('class revision', parsed.error.issues, documentId);
    return logAndThrow(new StorageError(ERROR_CODES.CLASS_REVISION_INVALID, 'Stored class revision is invalid.'));
  }
  return parsed.data;
}

export function parseStoredClassRevisionEnvelope(input: unknown, documentId: string = ''): { ordinal: number; value: ClassRevision } {
  const parsed: VvSafeParseResultT<VVInfer<typeof vv_ClassRevisionEnvelope>> = vv_ClassRevisionEnvelope.safeParse(input);
  if (!parsed.success) {
    logStorageValidationIssues('class history entry', parsed.error.issues, documentId);
    return logAndThrow(new StorageError(ERROR_CODES.CLASS_REVISION_INVALID, 'Stored class history entry is invalid.'));
  }
  return {
    ordinal: parsed.data.ordinal.exposeUnchecked(),
    value: parsed.data.value,
  };
}
