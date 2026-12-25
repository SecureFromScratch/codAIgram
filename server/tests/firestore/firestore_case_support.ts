import { JsonMap } from '@untrust/vv/zod';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import { TypeExpression, StringLiteral, onlyForTests } from '@codaigram/shared/class-types';
import type { ClassDetailsT, CompositeTypeT, CompositeTypeValueT, CompositeTypeMap, FieldType, ClassMemberT, ClassMemberOverloadT, ClassRelationT } from '@codaigram/shared/class-types';
import type { ClassUpdate, MemberUpdate, OverloadUpdate, RelationUpdate } from '../../dist/class-revision.js';

export const INITIAL_CLASS_DETAILS_FIXTURES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: 'ClassDiagram',
    component: '',
    methods: [
      {
        name: 'addClass',
        overloads: [{
          args: [{ arg: 'name', t: 'string' }, { arg: 'publicMethods', t: 'string[]' }]
        }],
      },
      {
        name: 'addPartialClass',
        overloads: [{ args: [{ arg: 'name', t: 'string' }] }]
      },
      {
        name: 'connectClasses',
        overloads: [{
          args: [{ arg: 'from', t: 'string' }, { arg: 'to', t: 'string' }, { arg: 'connectionType', t: 'ConnectionType' }, { arg: 'arity', t: 'integer' }]
        }],
      },
      { name: 'recalcLayout', overloads: [{ args: [] }] },
    ],
    relations: [
      {
        kind: 'OWNS',
        name: 'classes',
        target: 'Class',
        many: true
      },
    ],
  },
  {
    name: 'Class',
    component: '',
    methods: [],
    relations: [],
    state: 'partial',
  },
]);

function classMemberToUpdate(member: ClassMemberT): MemberUpdate {
  const result: MemberUpdate = {
    name: typeof member.name === 'string' ? member.name : member.name.exposeUnchecked(),
    overloads: member.overloads.map(classOverloadToUpdate),
  };
  return result;
}

function classOverloadToUpdate(overload: ClassMemberOverloadT): OverloadUpdate {
  const args: FieldType[] = overload.args.map((field): FieldType => ({
    arg: typeof field.arg === 'string' ? field.arg : field.arg.exposeUnchecked(),
    t: exposeCompositeType(field.t),
  }));
  return { args };
}

function exposeText(value: string | { exposeUnchecked(): string }): string {
  return typeof value === 'string' ? value : value.exposeUnchecked();
}

function exposeCompositeType(value: CompositeTypeValueT): CompositeTypeT {
  if (value instanceof TypeExpression) return value.exposeUnchecked();
  const result: JsonMap<CodingIdentifier, CompositeTypeT> = new JsonMap<CodingIdentifier, CompositeTypeT>();
  if (isCompositeTypeMap(value)) {
    for (const [key, nested] of value.entries()) result.set(key, exposeCompositeType(nested));
    return result;
  }
  return value.map((item: StringLiteral): string => item.exposeUnchecked());
}

function isCompositeTypeMap(value: CompositeTypeValueT): value is CompositeTypeMap {
  return value instanceof JsonMap;
}

function relationToUpdate(relation: ClassRelationT): RelationUpdate {
  const result: RelationUpdate = {
    kind: relation.kind,
    name: exposeText(relation.name),
    target: relation.target.exposeUnchecked(),
    many: relation.many,
  };
  if (relation.member) result.member = relation.member.exposeUnchecked();
  return result;
}

export function classDetailsToUpdate(value: ClassDetailsT): ClassUpdate {
  const update: ClassUpdate = {
    name: value.name.exposeUnchecked(),
    component: value.component === '' ? '' : value.component.exposeUnchecked(),
    methods: value.methods.map(classMemberToUpdate),
    relations: value.relations.map(relationToUpdate),
  };
  if (value.state) update.state = value.state;
  if (value.usage) update.usage = value.usage;
  update.sourceFile = value.sourceFile === 'editor' ? 'editor' : value.sourceFile.exposeUnchecked();
  if (value.modifiedAt) update.modifiedAt = value.modifiedAt.exposeUnchecked();
  if (value.aliasType !== undefined) update.aliasType = exposeCompositeType(value.aliasType);
  return update;
}
