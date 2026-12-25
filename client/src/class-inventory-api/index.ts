import type { ArchitecturalModule } from '../architecture/index';
import { logAndThrow, loggedFetch } from '../client_utils/index.js';
import { parseClassDetails, vv_ClassDetails, type ClassDetailsT, type ClassMemberNameT, type ClassMemberT } from '@codaigram/shared/class-types';
import type { UnknownJsonRecord } from '@codaigram/shared/unknown-json-record';
import { vv_SourcePath } from '@codaigram/shared/file-and-path';
import { IsoDateTime } from '@codaigram/shared/iso-date-time';
import { err, ok, type Result } from 'neverthrow';
import { vv, type VVInfer, type VvSafeParseResultT } from '@untrust/vv/zod';

export declare abstract class ClassInventoryApiModule extends ArchitecturalModule {}

export type MemberChangeStatusT = 'changed' | 'deleted';
export interface MemberChange {
  name: string;
  status: MemberChangeStatusT;
  member?: ClassMemberT;
}
export type ClassMemberChangesT = ReadonlyMap<string, readonly MemberChange[]>;
export interface ClassInventory {
  classes: ClassDetailsT[];
  memberChanges: ClassMemberChangesT;
}
// TEMPORARY COMPONENT FILTER FEATURE: Remove this endpoint helper together with the component selector if temporary graph filtering is retired.
export async function loadComponentNames(signal: AbortSignal, projectName: string): Promise<string[]> {
  const response: Response = await loggedFetch(`/api/${encodeURIComponent(projectName)}/getComponents`, { signal });
  if (!response.ok) logAndThrow(new Error('Could not load component names.'));
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every((item: unknown) : boolean => typeof item === 'string')) logAndThrow(new Error('Invalid component names response.'));
  return data;
}

const vv_ScannedFolderApiRecord = vv.object({
  path: vv_SourcePath,
  lastScanned: vv.optional(IsoDateTime),
  removedOn: vv.optional(IsoDateTime),
});
type ScannedFolderApiRecordT = VVInfer<typeof vv_ScannedFolderApiRecord>;

export async function loadScannedFolderPaths(signal: AbortSignal, projectName: string): Promise<string[]> {
  const response: Response = await loggedFetch(`/api/${encodeURIComponent(projectName)}/getScannedFolders`, { signal });
  if (!response.ok) logAndThrow(new Error('Could not load scanned folder paths.'));
  const data: unknown = await response.json();
  if (!Array.isArray(data)) logAndThrow(new Error('Invalid scanned folder paths response.'));
  const items: unknown[] = data;
  const records: ScannedFolderApiRecordT[] = [];
  for (const item of items) {
    const parsed: VvSafeParseResultT<ScannedFolderApiRecordT> = vv_ScannedFolderApiRecord.safeParse(item);
    if (!parsed.success) logAndThrow(new Error('Invalid scanned folder paths response.'));
    records.push(parsed.data);
  }
  // TODO: Return SourcePathT values from this API instead of exposing them as strings.
  return records.flatMap((record: ScannedFolderApiRecordT): string[] => record.lastScanned && !record.removedOn ? [record.path.exposeUnchecked()] : []);
}

interface GetClassesResponseJson {
  readonly classes: unknown[];
  readonly lastChange?: unknown;
}

interface LastClassChangeJson {
  readonly classes: unknown[];
}

interface ChangedClassJson {
  readonly name: string;
  readonly changes: unknown[];
}

interface MemberDeltaJson {
  readonly kind: 'member';
  readonly before: unknown;
  readonly after: unknown;
}

export async function loadClassDetails(signal: AbortSignal, projectName: string, component: string = '*'): Promise<ClassInventory> {
  const response: Response = await loggedFetch(`/api/${encodeURIComponent(projectName)}/getClasses?component=${encodeURIComponent(component)}`, { signal });
  if (!response.ok) logAndThrow(new Error('Could not load class details.'));
  const data: unknown = await response.json();
  if (!isGetClassesResponseJson(data)) logAndThrow(new Error('Invalid class details response.'));
  return {
    classes: data.classes.map((item: unknown) : ClassDetailsT => parseClassDetails(item, logAndThrow)),
    memberChanges: memberChanges(data),
  };
}

function isGetClassesResponseJson(value: unknown): value is UnknownJsonRecord & GetClassesResponseJson {
  return isRecord(value) && 'classes' in value && Array.isArray(value.classes);
}

function isLastClassChangeJson(value: unknown): value is UnknownJsonRecord & LastClassChangeJson {
  return isRecord(value) && 'classes' in value && Array.isArray(value.classes);
}

function isChangedClassJson(value: unknown): value is UnknownJsonRecord & ChangedClassJson {
  return isRecord(value) && typeof value.name === 'string' && Array.isArray(value.changes);
}

function isMemberDeltaJson(value: unknown): value is UnknownJsonRecord & MemberDeltaJson {
  return isRecord(value) && value.kind === 'member' && 'before' in value && 'after' in value;
}

function isRecord(value: unknown): value is UnknownJsonRecord {
  // UNTRUST-ALLOW-NULLISH: HTTP JSON can contain null at every object position, so this boundary helper rejects null before later code reads named fields from an untrusted value.
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function memberChanges(data: GetClassesResponseJson): ClassMemberChangesT {
  const result: Map<string, MemberChange[]> = new Map();
  if (!('lastChange' in data) || !isLastClassChangeJson(data.lastChange)) return result;
  data.lastChange.classes.forEach((classChange: unknown): void => collectClassMemberChanges(classChange, result));
  return result;
}

function collectClassMemberChanges(classChange: unknown, result: Map<string, MemberChange[]>): void {
  if (!isChangedClassJson(classChange)) return;
  const changes: MemberChange[] = [];
  classChange.changes.forEach((change: unknown): void => collectMemberChange(change, changes));
  if (changes.length > 0) result.set(classChange.name, changes);
}

function collectMemberChange(change: unknown, changes: MemberChange[]): void {
  if (!isMemberDeltaJson(change)) return;
  const before: unknown = change.before;
  const after: unknown = change.after;
  if (after === 'absent') {
    const beforeMember: Result<ClassMemberT, Error> = parseMember(before);
    if (beforeMember.isOk()) {
      changes.push({
        name: identifierText(beforeMember.value.name),
        status: 'deleted',
        member: beforeMember.value,
      });
    }
    return;
  }
  const afterMember: Result<ClassMemberT, Error> = parseMember(after);
  if (afterMember.isOk()) changes.push({
    name: identifierText(afterMember.value.name),
    status: 'changed',
  });
}

function parseMember(value: unknown): Result<ClassMemberT, Error> {
  const parsed: VvSafeParseResultT<ClassDetailsT> = vv_ClassDetails.safeParse({
    name: 'Member',
    component: '',
    methods: [value],
    relations: [],
  });
  if (!parsed.success) return err(new Error('Invalid class member delta.'));
  const member: ClassMemberT | undefined = parsed.data.methods.at(0);
  return member ? ok(member) : err(new Error('Invalid class member delta.'));
}

function identifierText(value: ClassMemberNameT): string {
  return typeof value === 'string' ? value : value.exposeUnchecked();
}

