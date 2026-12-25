import { vv_ClassDefinitionLocation, vv_ComponentName } from './file-and-path.js';
import { IsoDateTime } from './iso-date-time.js';
import { ALLOWDUPS, PUBLIC, PublicDisclosure, UNIQUE, JsonMap, ValidatedString, ValidationError, vv, type VVInfer, type VvSafeParseResultT, type VvSchema } from '@untrust/vv/zod';
import { CodingIdentifier, PrintableAscii } from '@untrust/vv/prebuilt';
import { err, ok, type Result } from 'neverthrow';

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

// Typical values: "Widget", "Box<T>", "Factory<T extends Value>", "VvSchema<Output, Input, { readonly objectShape: Shape }>"
export class GenerifiedCodingIdentifier extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 100, PUBLIC); }

  protected normalizeOrError(value: string): Result<string, ValidationError> {
    const normalized: string = value.normalize('NFC').trim();
    return hasValidGenerifiedIdentifier(normalized)
      ? ok(normalized)
      : err(new ValidationError(value, this.validityDescription()));
  }

  protected validityDescription(): string {
    return 'Must be a coding identifier with balanced generic type arguments.';
  }
}

export const vv_GenerifiedCodingIdentifier = vv.val(GenerifiedCodingIdentifier);

function hasValidGenerifiedIdentifier(value: string): boolean {
  const end: number = parseGenerifiedTypeName(value, 0);
  return end === value.length;
}

function parseGenerifiedTypeName(value: string, start: number): number {
  let cursor: number = readIdentifier(value, start);
  if (cursor < 0) return -1;
  if (value[cursor] !== '<') return cursor;
  cursor += 1;
  cursor = skipGenericSpaces(value, cursor);
  cursor = parseGenericArgument(value, cursor);
  if (cursor < 0) return -1;
  cursor = skipGenericSpaces(value, cursor);
  while (value[cursor] === ',') {
    cursor = skipGenericSpaces(value, cursor + 1);
    cursor = parseGenericArgument(value, cursor);
    if (cursor < 0) return -1;
    cursor = skipGenericSpaces(value, cursor);
  }
  return value[cursor] === '>' ? cursor + 1 : -1;
}

function parseGenericArgument(value: string, start: number): number {
  let cursor: number = skipGenericSpaces(value, start);
  cursor = value[cursor] === '{' ? parseObjectType(value, cursor) : parseGenerifiedTypeName(value, cursor);
  if (cursor < 0) return -1;
  const afterType: number = skipGenericSpaces(value, cursor);
  if (!isKeywordAt(value, afterType, 'extends')) return cursor;
  return parseGenericArgument(value, afterType + 'extends'.length);
}

function parseObjectType(value: string, start: number): number {
  let cursor: number = skipGenericSpaces(value, start + 1);
  if (value[cursor] === '}') return cursor + 1;
  while (cursor < value.length) {
    if (isKeywordAt(value, cursor, 'readonly')) cursor = skipGenericSpaces(value, cursor + 'readonly'.length);
    cursor = readIdentifier(value, cursor);
    if (cursor < 0) return -1;
    if (value[cursor] === '?') cursor += 1;
    cursor = skipGenericSpaces(value, cursor);
    if (value[cursor] !== ':') return -1;
    cursor = parseGenericArgument(value, cursor + 1);
    if (cursor < 0) return -1;
    cursor = skipGenericSpaces(value, cursor);
    if (value[cursor] === '}') return cursor + 1;
    if (value[cursor] !== ',' && value[cursor] !== ';') return -1;
    cursor = skipGenericSpaces(value, cursor + 1);
    if (value[cursor] === '}') return cursor + 1;
  }
  return -1;
}

function isKeywordAt(value: string, start: number, keyword: string): boolean {
  if (!value.startsWith(keyword, start)) return false;
  const next: string = value[start + keyword.length] ?? '';
  return !/^[A-Za-z0-9_]$/u.test(next);
}

function readIdentifier(value: string, start: number): number {
  const first: string = value[start] ?? '';
  if (!/^[A-Za-z_]$/u.test(first)) return -1;
  let cursor: number = start + 1;
  while (/^[A-Za-z0-9_]$/u.test(value[cursor] ?? '')) cursor += 1;
  return cursor;
}

function skipGenericSpaces(value: string, start: number): number {
  let cursor: number = start;
  while (/^\s$/u.test(value[cursor] ?? '')) cursor += 1;
  return cursor;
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

export type CompositeTypeValueT = TypeExpression | readonly StringLiteral[] | CompositeTypeMap;
export interface CompositeTypeMap extends Omit<JsonMap<CodingIdentifier, CompositeTypeValueT>, 'set' | 'delete'> {}
export const vv_CompositeType: VvSchema<CompositeTypeValueT> = vv.lazy(
  (): VvSchema<CompositeTypeValueT> => vv.union([TypeExpression, vv.array(StringLiteral, { min: 0, max: 100 }, ALLOWDUPS), vv.recordMap(CodingIdentifier, vv_CompositeType, { min: 0, max: 100 })]),
);

export const vv_PseudoArgForField = vv.object({
  arg: vv.enum(['+RO', '+RW', '+GET', '+SET', '+PROP']),
  t: vv_CompositeType
});

const vv_PseudoArgForReturnType = vv.object({ arg: vv.literal('+RET'), t: vv_CompositeType });

// Typical values: "options", "value"
const vv_CallArgument = vv.object({ arg: vv_GenerifiedCodingIdentifier, t: vv_CompositeType });

const vv_OverloadField = vv.object({
  args: vv.array(vv_PseudoArgForField, { min: 1, max: 1 }, ALLOWDUPS)
})
export type ClassFieldOverloadT = VVInfer<typeof vv_OverloadField>;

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
export const vv_OverloadMethod = vv.object({ args: vv_MethodArguments });
export type ClassMethodOverloadT = VVInfer<typeof vv_OverloadMethod>;
const vv_ModifiedOverloadMethod = vv.object({
  args: vv_MethodArguments,
  modifies: vv.union([vv.val(OverloadSignature), vv.literal('')]).optional(),
});
export type ModifiedClassMethodOverloadT = VVInfer<typeof vv_ModifiedOverloadMethod>;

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

function hasFieldAndMethodOverloads(overloads: readonly ModifiedClassMemberOverloadT[]): boolean {
  const hasField: boolean = overloads.some((overload: ModifiedClassMemberOverloadT): boolean => {
    const first: string | GenerifiedCodingIdentifier | undefined = overload.args[0]?.arg;
    return first === '+RO' || first === '+RW' || first === '+GET' || first === '+SET' || first === '+PROP';
  });
  const hasMethod: boolean = overloads.some((overload: ModifiedClassMemberOverloadT): boolean => {
    const first: string | GenerifiedCodingIdentifier | undefined = overload.args[0]?.arg;
    return first !== '+RO' && first !== '+RW' && first !== '+GET' && first !== '+SET' && first !== '+PROP';
  });
  return hasField && hasMethod;
}

const vv_ClassHybridMember = vv.refine(vv.object({
  name: CodingIdentifier,
  overloads: vv.array(vv.union([vv_OverloadField, vv_OverloadMethod]), { min: 2, max: 100 }, ALLOWDUPS),
}), (member): boolean => hasFieldAndMethodOverloads(member.overloads), 'A combined field and method member must contain both overload kinds.');
const vv_ModifiedClassHybridMember = vv.refine(vv.object({
  name: CodingIdentifier,
  overloads: vv.array(vv.union([vv_OverloadField, vv_ModifiedOverloadMethod]), { min: 2, max: 100 }, ALLOWDUPS),
  modifies: vv.val(CodingIdentifier).optional(),
}), (member): boolean => hasFieldAndMethodOverloads(member.overloads), 'A combined field and method member must contain both overload kinds.');
export type ClassHybridMemberT = VVInfer<typeof vv_ClassHybridMember>;
export type ModifiedClassHybridMemberT = VVInfer<typeof vv_ModifiedClassHybridMember>;

export const vv_ClassCallable = vv.object({ // Callable object output
  name: vv.literal(''),
  overloads: vv.array(vv_OverloadMethod, { min: 1, max: 100 }, ALLOWDUPS),
});
export type ClassCallableT = VVInfer<typeof vv_ClassCallable>;

export const vv_TypesUnion = vv.object({ // Union of field-shaped type alternatives
  name: vv.literal(''),
  overloads: vv.array(vv_OverloadField, { min: 2, max: 100 }, ALLOWDUPS),
});
export type TypesUnionT = VVInfer<typeof vv_TypesUnion>;

export const vv_ModifiedClassMember = vv.union([
  vv_ModifiedClassMemberField,
  vv_ModifiedClassMethodCall,
  vv_ModifiedClassHybridMember,
  vv_TypesUnion,
  vv_ClassCallable,
]);
export const vv_ClassMember = vv.union([
  vv_ClassMemberField,
  vv_ClassMethodCall,
  vv_ClassHybridMember,
  vv_TypesUnion,
  vv_ClassCallable
]);
export type ModifiedClassMemberT = VVInfer<typeof vv_ModifiedClassMember>;
export type ClassMemberT = VVInfer<typeof vv_ClassMember>;
export type ClassMemberOverloadT = ClassFieldOverloadT | ClassMethodOverloadT;
export type ModifiedClassMemberOverloadT = ClassFieldOverloadT | ClassMethodOverloadT | ModifiedClassMethodOverloadT;
export type ClassMemberArgumentT = VVInfer<typeof vv_PseudoArgForField> | VVInfer<typeof vv_PseudoArgForReturnType> | VVInfer<typeof vv_CallArgument>;
export type ClassMemberNameT = CodingIdentifier | '';
export type ClassStateT = 'partial' | 'deleted' | 'delegate' | 'union' | 'alias' | 'module';
export type ClassUsageT = 'ex' | 'dto';

type ClassDetailsMethodsValidationInputT = VVInfer<typeof vv_ClassDetailsBase> & {
  readonly methods: readonly ClassDetailsMethodValidationInput[];
  readonly relations: readonly unknown[];
};

interface ClassDetailsMethodValidationInput {
  readonly name: CodingIdentifier | '';
  readonly overloads: readonly unknown[];
}

function hasValidClassDetailsAliasType(details: ClassDetailsMethodsValidationInputT): boolean {
  return !details.aliasType || details.state === 'alias' || details.state === 'union';
}

function hasValidClassDetailsMethods(details: ClassDetailsMethodsValidationInputT): boolean {
  if (details.state === 'delegate') {
    return details.methods.length === 1
      && details.methods[0]?.name === ''
      && details.methods[0].overloads.length > 0
      && details.relations.length === 0;
  }
  return details.methods.every((member): boolean => member.name !== '' || member.overloads.length > 0);
}

export const vv_ClassDetailsBase = vv.object({
  name: vv_GenerifiedCodingIdentifier,
  extends: vv_GenerifiedCodingIdentifier.optional(),
  component: vv_ComponentName,
  usage: vv.enum(['ex', 'dto']).optional(),
  sourceFile: vv_ClassDefinitionLocation.default('editor'),
  modifiedAt: vv.optional(IsoDateTime),
  state: vv.enum(['partial', 'deleted', 'delegate', 'union', 'alias', 'module']).optional(),
  aliasType: vv_CompositeType.optional(),
});
export const vv_ClassDetails = vv.refine(vv.refine(vv_ClassDetailsBase.extend({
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
    return onInvalidInput(new Error(`Invalid class details: ${JSON.stringify(parsed.error.issues)}`));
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
