import { ALLOWDUPS, type DisclosurePolicy, PUBLIC, PublicDisclosure, RedactedDisclosure, ValidatedNumber, ValidatedString, vv } from "@untrust/vv/zod";
import { compileValidator, type CompiledValidator } from "@untrust/mandate-core";
import { err, ok, Result, ResultAsync } from "neverthrow";
import type { z } from "zod";
function validValueOrUndefined<T>(isValid: boolean, value: T): T | undefined {
  if (isValid) return value;
  // UNTRUST-ALLOW-NULLISH: VV's normalization hook requires undefined to signal that the candidate value failed its value validation, so this boundary adapter must return it for every invalid candidate.
  return undefined;
}
class NumberDisclosure implements DisclosurePolicy<number, number> {
  toPublicValue(value: number): number { return value; }
  toPublicRepresentation(value: number): string { return String(value); }
}
const PUBLIC_NUMBER: NumberDisclosure = new NumberDisclosure();
const REDACTED: RedactedDisclosure = new RedactedDisclosure();
// Typical values: 1
class ProtocolVersion extends ValidatedNumber<NumberDisclosure> {
  public constructor(value: number) { super(value, 1, 1, PUBLIC_NUMBER); }
  protected normalizeOrUndefine(value: number): number | undefined { return validValueOrUndefined(Number.isSafeInteger(value), value); }
  protected validityDescription() { return "Must be a supported protocol version."; }
}
// Typical values: "chat", "chat/ask", "scan/classes", "code/get"
class MessageType extends ValidatedString<RedactedDisclosure> {
  public constructor(value: string) { super(value, 1, 128, REDACTED); }
  protected normalizeOrUndefine(value: string): string | undefined { return validValueOrUndefined(/^[\s\S]+$/u.test(value), value); }
  protected validityDescription() { return "Must not be empty."; }
}
// Typical values: "cancel"
class CancellationType extends ValidatedString<RedactedDisclosure> {
  public constructor(value: string) { super(value, 6, 6, REDACTED); }
  protected normalizeOrUndefine(value: string): string | undefined { return validValueOrUndefined(value === "cancel", value); }
  protected validityDescription() { return "Must be a supported cancellation message type."; }
}
// Typical values: "request-1", "0e3d5b84-7e6b-4da8-8f62-385fd2bc9e1d"
class RequestId extends ValidatedString<RedactedDisclosure> {
  public constructor(value: string) { super(value, 1, 4096, REDACTED); }
  protected normalizeOrUndefine(value: string): string | undefined { return validValueOrUndefined(/^[\s\S]+$/u.test(value), value); }
  protected validityDescription() { return "Must not be empty."; }
}
// Typical values: "Explain this class", "Summarize the selected method."
class ChatPrompt extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 65536, PUBLIC); }
  protected normalizeOrUndefine(value: string): string | undefined { return validValueOrUndefined(/^[\s\S]+$/u.test(value), value); }
  protected validityDescription() { return "Must not be empty."; }
}
// Typical values: "C:/work/project", "workspace/project"
class WorkspacePath extends ValidatedString<RedactedDisclosure> {
  public constructor(value: string) { super(value, 1, 4096, REDACTED); }
  protected normalizeOrUndefine(value: string): string | undefined { return validValueOrUndefined(/^[\s\S]+$/u.test(value), value); }
  protected validityDescription() { return "Must not be empty."; }
}
// Typical values: 0, 1732640000000
class UnixTimestampMilliseconds extends ValidatedNumber<NumberDisclosure> {
  public constructor(value: number) { super(value, 0, Number.MAX_SAFE_INTEGER, PUBLIC_NUMBER); }
  protected normalizeOrUndefine(value: number): number | undefined { return validValueOrUndefined(Number.isSafeInteger(value), value); }
  protected validityDescription() { return "Must be a nonnegative safe integer."; }
}
// Typical values: "codaigram", "customer workspace"
class ProjectName extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 1, 4096, PUBLIC); }
  protected normalizeOrUndefine(value: string): string | undefined { return validValueOrUndefined(/^[\s\S]+$/u.test(value), value); }
  protected validityDescription() { return "Must not be empty."; }
}
// Typical values: "src/app.ts", "Customer", "getName"
class Text extends ValidatedString<PublicDisclosure> {
  public constructor(value: string) { super(value, 0, 4096, PUBLIC); }
  protected normalizeOrUndefine(value: string): string | undefined { return validValueOrUndefined(/^[\s\S]*$/u.test(value), value); }
  protected validityDescription() { return "Must be valid text."; }
}
const vv_ProtocolVersion: z.ZodType<ProtocolVersion, number> = vv.number(ProtocolVersion);
const vv_UnixTimestampMilliseconds: z.ZodType<UnixTimestampMilliseconds, number> = vv.number(UnixTimestampMilliseconds);
const requestValidator: CompiledValidator<unknown> = compileValidator(vv.object({
  version: vv_ProtocolVersion,
  type: MessageType,
  id: RequestId
}), { source: "body"});
const chatPromptValidator: CompiledValidator<unknown> = compileValidator(vv.object({
  version: vv_ProtocolVersion,
  type: MessageType,
  id: RequestId,
  prompt: ChatPrompt,
  cwd: WorkspacePath,
  workFolders: vv.array(WorkspacePath, { min: 0, max: 256}, ALLOWDUPS),
  syncTimestamp: vv_UnixTimestampMilliseconds,
  projectName: ProjectName,
  relatedFile: Text,
  relatedClass: Text,
  relatedMember: Text
}), { source: "body"});
const cancellationValidator: CompiledValidator<unknown> = compileValidator(vv.object({
  version: vv_ProtocolVersion,
  type: CancellationType,
  id: RequestId,
  targetId: RequestId
}), { source: "body"});
const parseJson: (text: string) => Result<unknown, string> = Result.fromThrowable((text: string): unknown => JSON.parse(text) as unknown, (): string => "Invalid JSON");
export interface ValidatedRequest {
  readonly type: string;
  readonly id: string;
  readonly targetId?: string;
  readonly prompt?: string;
}
interface BaseRequestJson {
  readonly type: string;
  readonly id: string;
  readonly targetId?: string;
}
function isBaseRequestJson(value: unknown): value is BaseRequestJson {
  return typeof value === "object" && value !== null && "type" in value && typeof value.type === "string" && "id" in value && typeof value.id === "string" && (! ("targetId" in value) || typeof value.targetId === "string");
}
export async function validateChatPromptRequest(value: unknown): Promise<Result<void, string>> {
  const validation: Result<unknown, string> = await ResultAsync.fromPromise(Promise.resolve(chatPromptValidator.validate(value)), (): string => "Invalid chat prompt");
  // UNTRUST-ALLOW-NULLISH: This success result intentionally carries undefined because the public API reports validation status only and the neverthrow Result<void, E> success payload is represented by undefined.
  return validation.isErr() ? err("Invalid chat prompt") : ok(undefined);
}
export async function validateRequest(text: string): Promise<Result<ValidatedRequest, string>> {
  const parsed: Result<unknown, string> = parseJson(text);
  if (parsed.isErr())
    return err("Invalid JSON");
  const message: unknown = parsed.value;
  if (!isBaseRequestJson(message)) return err("Invalid request");
  const isCancellation: boolean = message.type === "cancel";
  if (isCancellation) {
    const cancellation: Result<unknown, string> = await ResultAsync.fromPromise(Promise.resolve(cancellationValidator.validate(message)), (): string => "Invalid cancellation");
    if (cancellation.isErr())
      return err("Invalid cancellation");
    if (typeof message.targetId !== "string") return err("Invalid cancellation");
    return ok({
      type: message.type,
      id: message.id,
      targetId: message.targetId
    });
  }
  const validation: Result<unknown, string> = await ResultAsync.fromPromise(Promise.resolve(requestValidator.validate(message)), (): string => "Invalid request");
  if (validation.isErr())
    return err("Invalid request");
  return ok({ type: message.type, id: message.id });
}
