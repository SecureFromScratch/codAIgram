import { PUBLIC, PublicDisclosure, ValidatedNumber, ValidatedString, ValidationError, type DisclosurePolicy, vv } from '@untrust/vv/zod';
import { err, ok, type Result } from 'neverthrow';

import { Uuid, PrintableAscii, SingleLineUnicode } from '@untrust/vv/prebuilt';
export { Filepath, vv_SourcePath, vv_SourcePathOrEmpty } from '@codaigram/shared/file-and-path';
export { IsoDateTime } from '@codaigram/shared/iso-date-time';

/*abstract class StoredText extends ValidatedString<PublicDisclosure> {
  protected normalizeOrError(value: string): Result<string, ValidationError> {
    return this.accepts(value) ? ok(value) : err(new ValidationError(value, this.validityDescription()));
  }
  protected validityDescription(): string { return 'Stored text does not match its required format.'; }
  protected abstract accepts(value: string): boolean;
}*/

// Typical values: "v1", "2026-11-16T14:38:25.201Z"
export class VersionTag extends PrintableAscii<PublicDisclosure> {
  public constructor(value: string) { super(value, PUBLIC); }
  protected min(): number { return 1; }
  protected max(): number { return 100; }
}
// Typical values: "", "display name"
export class MemberName extends PrintableAscii<PublicDisclosure> {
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
  return CompositeTypeText.tryParse(value).isOk();
}
// Typical values: "", "2026-11-16T14:38:25.201Z"
/*export class SourceTime extends StoredText {
  public constructor(value: string) { super(value, 0, 100, PUBLIC); }
  protected accepts(_value: string): boolean { return true; }
}*/
// Typical values: "key: string", "result: { id: CodingIdentifier }"
export class OverloadSignature extends SingleLineUnicode<PublicDisclosure> {
  public constructor(value: string) { super(value, 0, 100000, PUBLIC); }
}
class NumberDisclosure implements DisclosurePolicy<number, number> {
  toPublicValue(value: number): number { return value; }
  toPublicRepresentation(value: number): string { return String(value); }
}
const NUMBER_DISCLOSURE: NumberDisclosure = new NumberDisclosure();
// Typical values: 1, 42
export class Ordinal extends ValidatedNumber<NumberDisclosure> {
  public constructor(value: number) { super(value, 1, Number.MAX_SAFE_INTEGER, NUMBER_DISCLOSURE); }
  protected normalizeOrError(value: number): Result<number, ValidationError> {
    return Number.isSafeInteger(value) ? ok(value) : err(new ValidationError(value, this.validityDescription()));
  }
  protected validityDescription(): string { return 'Must be a positive safe integer.'; }
}

export const vv_ClassGuid = vv.val(Uuid);
