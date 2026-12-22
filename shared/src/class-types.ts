import { vv_ComponentName, vv_SourcePath } from './file-and-path.js';
import { IsoDateTime } from './iso-date-time.js';
import { ALLOWDUPS, PUBLIC, PublicDisclosure, UNIQUE, JsonMap, ValidationError, vv, type VVInfer, type VvSafeParseResultT, type VvSchema } from '@untrust/vv/zod';
import { CodingIdentifier, PrintableAscii } from '@untrust/vv/prebuilt';
import type { Result } from 'neverthrow';

export interface ClassRelation {
  kind: 'OWNS' | 'REF' | 'UNK';
  name: string;
  member?: string;
  target: string;
  // UNTRUST-ALLOW-BOOLEAN: The existing class-details contract encodes relation multiplicity as a boolean; its established wire shape must be retained.
  many: boolean;
}

/*export interface ClassMember {
  name: string;
  overloads: { args: ArgsListT }[];
}*/

export interface FieldType {
  arg: string;
  t: CompositeTypeT;
}

// Typical values: "example", "example with spaces"
export class TypeExpression extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 1; }
  protected max(): number { return 1000; }
};
// Typical values: "example", "example with spaces"
export class StringLiteral extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 1; }
  protected max(): number { return 30; }
}

export type CompositeTypeValueT = TypeExpression | StringLiteral[] | JsonMap<CodingIdentifier, CompositeTypeValueT>;
export const vv_CompositeType: VvSchema<CompositeTypeValueT> = vv.lazy(
  (): VvSchema<CompositeTypeValueT> => vv.union([TypeExpression, vv.array(StringLiteral, { min: 0, max: 100 }, ALLOWDUPS), vv.recordMap(CodingIdentifier, vv_CompositeType, { min: 0, max: 100 })]),
);

export const vv_PseudoArgForField = vv.object({
  arg: vv.enum(['+RO', '+RW', '+GET', '+SET', '+PROP']),
  t: vv_CompositeType
});

const vv_PseudoArgForReturnType = vv.object({ arg: vv.literal('+RET'), t: vv_CompositeType });

// Typical values: "options", "value"
const vv_CallArgument = vv.object({ arg: CodingIdentifier, t: vv_CompositeType });

const vv_OverloadField = vv.object({
  args: vv.array(vv_PseudoArgForField, { min: 1, max: 1 }, ALLOWDUPS)
})

// Typical values: "", "+RW: string", "options: { name: string }"
class OverloadSignature extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 0; }
  protected max(): number { return 256000; }
}

export const vv_MethodArguments = vv.refine(
  vv.array(
    vv.union([vv_PseudoArgForReturnType, vv_CallArgument]),
    { min: 0, max: 100 }, ALLOWDUPS),
  (arr): boolean => arr.every((field, index): boolean => field.arg !== '+RET' || index === 0));
export const vv_OverloadMethod = vv.object({
  args: vv_MethodArguments,
});
const vv_ModifiedOverloadMethod = vv.object({
  args: vv_MethodArguments,
  modifies: vv.union([vv.val(OverloadSignature), vv.literal('')]).optional(),
});

const vv_ClassName = vv.val(CodingIdentifier);
const vv_RelationName = vv.union([CodingIdentifier, vv.literal('')]);
export const vv_ClassRelation = vv.object({
  kind: vv.enum(['OWNS', 'REF', 'UNK']),
  name: vv_RelationName,
  member: vv.optional(CodingIdentifier),
  target: vv_ClassName,
  many: vv.boolean(),
});
export const vv_ModifiedClassRelation = vv.object({
  kind: vv.enum(['OWNS', 'REF', 'UNK']),
  name: vv_RelationName,
  member: vv.optional(CodingIdentifier),
  target: vv_ClassName,
  many: vv.boolean(),
  modifies: vv_RelationName.optional(),
});
export type ModifiedClassRelationT = VVInfer<typeof vv_ModifiedClassRelation>;
export type ClassRelationT = VVInfer<typeof vv_ClassRelation>;

export const vv_ClassMemberField = vv.object({ // Member field output
  name: CodingIdentifier,
  overloads: vv.array(vv_OverloadField, { min: 1, max: 1 }, ALLOWDUPS),
});
export const vv_ModifiedClassMemberField = vv.object({ // Member field update
  name: CodingIdentifier,
  overloads: vv.array(vv_OverloadField, { min: 1, max: 1 }, ALLOWDUPS),
  modifies: vv.val(CodingIdentifier).optional(),
});
export type ModifiedClassMemberFieldT = VVInfer<typeof vv_ModifiedClassMemberField>;
export type ClassMemberFieldT = VVInfer<typeof vv_ClassMemberField>;

export const vv_ClassMethodCall = vv.object({ // Method call output
  name: CodingIdentifier,
  overloads: vv.array(vv_OverloadMethod, { min: 0, max: 100 }, ALLOWDUPS),
});
export const vv_ModifiedClassMethodCall = vv.object({ // Method call update
  name: CodingIdentifier,
  overloads: vv.array(vv_ModifiedOverloadMethod, { min: 0, max: 100 }, ALLOWDUPS),
  modifies: vv.val(CodingIdentifier).optional(),
});
export type ModifiedClassMethodCallT = VVInfer<typeof vv_ModifiedClassMethodCall>;
export type ClassMethodCallT = VVInfer<typeof vv_ClassMethodCall>;

export const vv_ClassCallable = vv.object({ // Callable object output
  name: vv.enum(['']),
  overloads: vv.array(vv_OverloadMethod, { min: 1, max: 100 }, ALLOWDUPS),
});
export type ClassCallableT = VVInfer<typeof vv_ClassCallable>;

export const vv_ModifiedClassMember = vv.union([
  vv_ModifiedClassMemberField,
  vv_ModifiedClassMethodCall,
  vv_ClassCallable,
]);
export const vv_ClassMember = vv.union([
  vv_ClassMemberField,
  vv_ClassMethodCall,
  vv_ClassCallable
]);
export type ModifiedClassMemberT = VVInfer<typeof vv_ModifiedClassMember>;
export type ClassMemberT = VVInfer<typeof vv_ClassMember>;

type ClassStateT = 'partial' | 'deleted' | 'delegate' | 'union' | 'alias' | 'module';
interface ClassDetailsMethodsValidationInput {
  readonly state: ClassStateT | undefined;
  readonly aliasType: CompositeTypeValueT | undefined;
  readonly methods: readonly { readonly name: CodingIdentifier | ''; readonly overloads: readonly unknown[] }[];
  readonly relations: readonly unknown[];
}

function hasValidClassDetailsAliasType(details: ClassDetailsMethodsValidationInput): boolean {
  return details.aliasType === undefined || details.state === 'alias' || details.state === 'union';
}

function hasValidClassDetailsMethods(details: ClassDetailsMethodsValidationInput): boolean {
  if (details.state === 'delegate') {
    return details.methods.length === 1
      && details.methods[0]?.name === ''
      && details.methods[0].overloads.length > 0
      && details.relations.length === 0;
  }
  return details.methods.every((member): boolean => member.name !== '' || member.overloads.length > 0);
}

export const vv_ClassDetailsBase = vv.object({
  name: CodingIdentifier,
  component: vv_ComponentName,
  usage: vv.enum(['ex', 'dto']).optional(),
  sourceFile: vv_SourcePath.optional(),
  modifiedAt: vv.optional(IsoDateTime),
  state: vv.enum(['partial', 'deleted', 'delegate', 'union', 'alias', 'module']).optional(),
  aliasType: vv_CompositeType.optional(),
});
const vv_ClassDetails = vv.refine(vv.refine(vv_ClassDetailsBase.extend({
  methods: vv.array(vv_ClassMember, { min: 0, max: 100 }, UNIQUE, (value: ClassMemberT) => value.name),
  relations: vv.array(vv_ClassRelation, { min: 0, max: 100 }, UNIQUE, (value: ClassRelationT) => value.name),
}), hasValidClassDetailsAliasType, 'Alias types are only valid for alias or union classes.'), hasValidClassDetailsMethods, 'Invalid class members for this class state.');
const vv_ModifiedClassDetails = vv.refine(vv.refine(vv_ClassDetailsBase.extend({
  methods: vv.array(vv_ModifiedClassMember, { min: 0, max: 100 }, UNIQUE, (value: ModifiedClassMemberT) => value.name),
  relations: vv.array(vv_ModifiedClassRelation, { min: 0, max: 100 }, UNIQUE, (value: ModifiedClassRelationT) => value.name),
}), hasValidClassDetailsAliasType, 'Alias types are only valid for alias or union classes.'), hasValidClassDetailsMethods, 'Invalid class members for this class state.');
export type ClassDetailsT = VVInfer<typeof vv_ClassDetails>;
export type ModifiedClassDetailsT = VVInfer<typeof vv_ModifiedClassDetails>;

type ClassDetailsSchemaT = typeof vv_ClassDetails;
type ModifiedClassDetailsSchemaT = typeof vv_ModifiedClassDetails;
const classDetailsDuplicateNameWorkaround: ClassDetailsSchemaT = vv_ClassDetails;
const modifiedClassDetailsDuplicateNameWorkaround: ModifiedClassDetailsSchemaT = vv_ModifiedClassDetails;
export namespace onlyForTests {
  export const vv_ClassDetails: ClassDetailsSchemaT = classDetailsDuplicateNameWorkaround;
  export const vv_ModifiedClassDetails: ModifiedClassDetailsSchemaT = modifiedClassDetailsDuplicateNameWorkaround;
  export const vv_ClassDetailsList = vv.array(vv_ClassDetails, { min: 0, max: 100 }, ALLOWDUPS);
  export const vv_ModifiedClassDetailsList = vv.array(vv_ModifiedClassDetails, { min: 0, max: 100 }, ALLOWDUPS);
}

export type ArgsListT = FieldType[];
export type EnumValuesT = string[];
export type TypeNameT = string;
export type NamedTupleT = JsonMap<CodingIdentifier, CompositeTypeT>;
export type CompositeTypeT = TypeNameT | EnumValuesT | NamedTupleT;

export function parseClassDetails(value: unknown, onInvalidInput: (error: Error) => never): ClassDetailsT {
  const parsed: VvSafeParseResultT<ClassDetailsT> = vv_ClassDetails.safeParse(value);
  if (!parsed.success) {
    const validationMessage: string = parsed.error.issues.map((issue): string => issue.message).join('; ');
    return onInvalidInput(new Error(`Invalid class details: ${validationMessage}`));
  }
  return parsed.data;
}

export function parseModifiedClassDetails(value: unknown, onInvalidInput: (error: Error) => never): ModifiedClassDetailsT {
  const parsed: VvSafeParseResultT<ModifiedClassDetailsT> = vv_ModifiedClassDetails.safeParse(value);
  if (!parsed.success) {
    const validationMessage: string = parsed.error.issues.map((issue): string => issue.message).join('; ');
    return onInvalidInput(new Error(`Invalid class details: ${validationMessage}`));
  }
  return parsed.data;
}

export function validateExposedCompositeType(value: unknown, onInvalidInput: (error: Error) => never): CompositeTypeT {
  if (value instanceof TypeExpression) return value.exposeUnchecked();
  if (Array.isArray(value) && value.every((item: unknown): boolean => item instanceof StringLiteral)) {
    return value.map((item: StringLiteral): string => item.exposeUnchecked());
  }
  if (value instanceof JsonMap) {
    const result: NamedTupleT = new JsonMap<CodingIdentifier, CompositeTypeT>();
    for (const [key, child] of value) result.set(key, validateExposedCompositeType(child, onInvalidInput));
    return result;
  }
  const parsed: VvSafeParseResultT<CompositeTypeValueT> = vv_CompositeType.safeParse(value);
  if (!parsed.success) {
    const message: string = parsed.error.issues.map((issue): string => issue.message).join('; ');
    return onInvalidInput(new Error(`Invalid composite type: ${message}`));
  }
  return validateExposedCompositeType(parsed.data, onInvalidInput);
}

export function parseCodingIdentifier(value: string, onInvalidInput: (error: Error) => never): CodingIdentifier {
  const parsed: Result<CodingIdentifier, ValidationError> = CodingIdentifier.tryParse(value);
  if (parsed.isErr()) return onInvalidInput(new Error(`Invalid named tuple key '${value}': ${parsed.error.message}`));
  return parsed.value;
}
