import { PUBLIC, PublicDisclosure, ValidatedNumber, ValidatedString, type DisclosurePolicy, vv } from '@untrust/vv/zod';

import { PrintableAscii } from '@untrust/vv/zod';

abstract class StoredText extends ValidatedString<PublicDisclosure> {
  protected normalizeOrUndefine(value: string): string | undefined { return this.accepts(value) ? value : undefined; }
  protected validityDescription(): string { return 'Stored text does not match its required format.'; }
  protected abstract accepts(value: string): boolean;
}

// Typical values: "api-test", "user name"
class OriginName extends StoredText {
  public constructor(value: string) { super(value, 1, 100, PUBLIC); }
  protected accepts(value: string): boolean { return /^[^\x00-\x1f\x7f]+$/u.test(value); }
}
// Typical values: "v1", "2026-11-16T14:38:25.201Z"
class VersionTag extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 1; }
  protected max(): number { return 100; }
}
// Typical values: "unknown", "2026-11-16T14:38:25.201Z"
class ChangeTime extends StoredText {
  public constructor(value: string) { super(value, 1, 100, PUBLIC); }
  protected accepts(_value: string): boolean { return true; }
}
// Typical values: "", "display name"
class MemberName extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 0; }
  protected max(): number { return 1000; }
}
class CompositeTypeText extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 1; }
  protected max(): number { return 1000; }
}

export function isPrintableCompositeTypeText(value: string): boolean {
  return CompositeTypeText.tryParse(value).success;
}
// Typical values: "Customer", "field_1"
class Identifier extends StoredText {
  public constructor(value: string) { super(value, 1, 100, PUBLIC); }
  protected accepts(value: string): boolean { return /^[A-Za-z_][A-Za-z0-9_]*$/.test(value); }
}
// Typical values: "", "Customer"
class OptionalIdentifier extends StoredText {
  public constructor(value: string) { super(value, 0, 100, PUBLIC); }
  protected accepts(value: string): boolean { return /^(?:[A-Za-z_][A-Za-z0-9_]*)?$/.test(value); }
}
// Typical values: "01234567-89ab-4def-8123-456789abcdef"
class NonCryptoGuid extends StoredText {
  public constructor(value: string) { super(value, 36, 36, PUBLIC); }
  protected accepts(value: string): boolean { return /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/i.test(value); }
}
// Typical values: "src/app.ts", "source file.ts"
class SourceFile extends StoredText {
  public constructor(value: string) { super(value, 1, 1024, PUBLIC); }
  protected accepts(_value: string): boolean { return true; }
}
// Typical values: "", "src/app.ts"
class SourceFileOrEmpty extends StoredText {
  public constructor(value: string) { super(value, 0, 1024, PUBLIC); }
  protected accepts(_value: string): boolean { return true; }
}
// Typical values: "", "2026-11-16T14:38:25.201Z"
class SourceTime extends StoredText {
  public constructor(value: string) { super(value, 0, 100, PUBLIC); }
  protected accepts(_value: string): boolean { return true; }
}
// Typical values: "", "method(a: string)"
class RenameText extends StoredText {
  public constructor(value: string) { super(value, 0, 100000, PUBLIC); }
  protected accepts(_value: string): boolean { return true; }
}
// Typical values: "2026-11-16T14:38:25.201Z", "2026-11-16T14:38:25Z"
class IsoDateTime extends StoredText {
  public constructor(value: string) { super(value, 20, 100, PUBLIC); }
  protected accepts(value: string): boolean {
    const match: RegExpMatchArray | null = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/.exec(value);
    if (!match) return false;
    const year: number = Number(match[1]); const month: number = Number(match[2]); const day: number = Number(match[3]);
    const hour: number = Number(match[4]); const minute: number = Number(match[5]); const second: number = Number(match[6]);
    const date: Date = new Date(0); date.setUTCFullYear(year, month - 1, day); date.setUTCHours(hour, minute, second, 0);
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day && date.getUTCHours() === hour && date.getUTCMinutes() === minute && date.getUTCSeconds() === second;
  }
}
class NumberDisclosure implements DisclosurePolicy<number, number> {
  toPublicValue(value: number): number { return value; }
  toPublicRepresentation(value: number): string { return String(value); }
}
const NUMBER_DISCLOSURE: NumberDisclosure = new NumberDisclosure();
// Typical values: 1, 42
class Ordinal extends ValidatedNumber<NumberDisclosure> {
  public constructor(value: number) { super(value, 1, Number.MAX_SAFE_INTEGER, NUMBER_DISCLOSURE); }
  protected normalizeOrUndefine(value: number): number | undefined { return Number.isSafeInteger(value) ? value : undefined; }
  protected validityDescription(): string { return 'Must be a positive safe integer.'; }
}

export const ORIGIN_NAME = vv.expose(vv.val(OriginName));
export const VERSION_TAG = vv.expose(vv.val(VersionTag));
export const CHANGE_TIME = vv.expose(vv.val(ChangeTime));
export const MEMBER_NAME = vv.expose(vv.val(MemberName));
export const IDENTIFIER = vv.expose(vv.val(Identifier));
export const OPTIONAL_IDENTIFIER = vv.expose(vv.val(OptionalIdentifier));
export const NON_CRYPTO_GUID = vv.expose(vv.val(NonCryptoGuid));
export const SOURCE_FILE = vv.expose(vv.val(SourceFile));
export const SOURCE_FILE_OR_EMPTY = vv.expose(vv.val(SourceFileOrEmpty));
export const SOURCE_TIME = vv.expose(vv.val(SourceTime));
export const RENAME_TEXT = vv.expose(vv.val(RenameText));
export const ISO_DATE_TIME = vv.expose(vv.val(IsoDateTime));
export const ORDINAL = vv.expose(vv.number(Ordinal));
