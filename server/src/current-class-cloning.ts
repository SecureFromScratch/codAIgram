import { JsonMap } from '@untrust/vv/zod';
import type { CompositeTypeT, FieldType } from '@codaigram/shared/class-types';
import type { ClassHistory, ClassOrigin, ClassRevision, ClassUpdate, CurrentClass, CurrentMember, CurrentOverload, CurrentRelation, RevisionResult } from './class-revision.js';
import { CodingIdentifier } from '@untrust/vv/prebuilt';

export function cloneClassSnapshot(value: CurrentClass): CurrentClass {
  const result: CurrentClass = {
    name: value.name,
    ...(value.extends ? { extends: value.extends } : {}),
    component: value.component,
    methods: value.methods.map(cloneCurrentMember),
    relations: value.relations.map(cloneCurrentRelation),
  };
  if (value.usage) result.usage = value.usage;
  if (value.state) result.state = value.state;
  if (value.aliasType !== undefined) result.aliasType = cloneType(value.aliasType);
  if (value.nonCryptoGuid) result.nonCryptoGuid = value.nonCryptoGuid;
  if (value.sourceFile) result.sourceFile = value.sourceFile;
  if (value.modifiedAt) result.modifiedAt = value.modifiedAt;
  return result;
}

function cloneCurrentRelation(relation: CurrentRelation): CurrentRelation {
  const result: CurrentRelation = {
    kind: relation.kind,
    name: relation.name,
    target: relation.target,
    many: relation.many,
    changedAt: relation.changedAt || 'unknown',
    origin: {
      kind: relation.origin.kind,
      name: relation.origin.name,
      version: relation.origin.version,
    },
  };
  if (typeof relation.member === 'string') result.member = relation.member;
  return result;
}

function cloneCurrentMember(member: CurrentMember): CurrentMember {
  return {
    name: member.name,
    changedAt: member.changedAt || 'unknown',
    origin: {
      kind: member.origin.kind,
      name: member.origin.name,
      version: member.origin.version,
    },
    overloads: member.overloads.map(cloneCurrentOverload),
  };
}

function cloneCurrentOverload(overload: CurrentOverload): CurrentOverload {
  return {
    changedAt: overload.changedAt || 'unknown',
    origin: {
      kind: overload.origin.kind,
      name: overload.origin.name,
      version: overload.origin.version,
    },
    args: overload.args.map(cloneCurrentField),
  };
}

function cloneCurrentField(field: FieldType): FieldType {
  return { arg: field.arg, t: cloneType(field.t) };
}

export function cloneType(type: CompositeTypeT): CompositeTypeT {
  if (typeof type === 'string') return type;
  if (Array.isArray(type)) return [...type];
  const result: JsonMap<CodingIdentifier, CompositeTypeT> = new JsonMap<CodingIdentifier, CompositeTypeT>();
  for (const [name, value] of type.entries()) result.set(name, cloneType(value));
  return result;
}
