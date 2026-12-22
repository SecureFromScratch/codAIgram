import { PUBLIC, PublicDisclosure, ValidatedString, ValidationError, vv, type VVInfer } from '@untrust/vv/zod';
import { err, ok, type Result } from 'neverthrow';

// Typical values: "2026-11-16T14:38:25.201Z", "2026-11-16T14:38:25Z"
export class IsoDateTime extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 20, 30, PUBLIC); }

  protected normalizeOrError(value: string): Result<string, ValidationError> {
    return isValidIsoDateTime(value) ? ok(value) : err(new ValidationError(value, this.validityDescription()));
  }

  protected validityDescription(): string {
    return 'Must match an ISO UTC date-time with a valid calendar date and clock time.';
  }
}

// Typical values: "", "2026-11-16T14:38:25.201Z", "2026-11-16T14:38:25Z"
export const vv_IsoDateTimeOrEmpty = vv.union([vv.literal(''), IsoDateTime]);
export type IsoDateTimeOrEmptyT = VVInfer<typeof vv_IsoDateTimeOrEmpty>;

function isValidIsoDateTime(value: string): boolean {
  // UNTRUST-ALLOW-NULLISH: The regular expression returns null for unsupported timestamp shapes, and this explicit check lets the value reject them before reading date or time captures.
  const match: RegExpMatchArray | null = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?Z$/u.exec(value);
  if (!match) return false;

  const year: number = Number(match[1]);
  const month: number = Number(match[2]);
  const day: number = Number(match[3]);
  const hour: number = Number(match[4]);
  const minute: number = Number(match[5]);
  const second: number = Number(match[6]);
  const date: Date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);

  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
    && date.getUTCHours() === hour
    && date.getUTCMinutes() === minute
    && date.getUTCSeconds() === second;
}
