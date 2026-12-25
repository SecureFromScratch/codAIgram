/**
 * Architecture: the root repository owns one child repository per project name. Root calls
 * select a child by the requested project name, then delegate to that already-scoped child.
 * Delegation passes 'local' because the repository interface still requires a projectName;
 * a project-scoped repository ignores that argument and operates on itself. 'local' is not a
 * project identifier and does not select or create a project. This implementation is used
 * in tests and in-memory scenarios; production uses FirestoreClassRepository.
 */
import type { ClassRepository, ScannedFolderRecord, TestDetails, TestHistory, TestIdentifier, TestInventoryRepository, TestRecord } from './memory-repository.js';
import type { DatabaseClassChange, DatabaseClassDelta } from './memory-repository.js';
import { testRecordHistory, updateTestRecord } from './test-history.js';
import { parseClassDetails } from '@codaigram/shared/class-types';
import type { ArgsListT, ClassDetailsT } from '@codaigram/shared/class-types';
import { logAndThrow } from './server_utils.js';
import { classUpdateStatus, InvalidClassRevisionError, rebuildClassHistory, reviseClass } from './class-revision.js';
import { createNonCryptoGuid } from './non-crypto-guid.js';
import type { ClassHistory, ClassOrigin, ClassRevision, ClassUpdate, CurrentClass, CurrentMember, CurrentRelation, RevisionResult } from './class-revision.js';
import { cloneClassSnapshot } from './current-class-cloning.js';

function memberDetailsFromSnapshot(member: CurrentMember): { name: string; overloads: { args: ArgsListT }[] } {
  return {
    name: member.name,
    overloads: member.overloads.map((overload): { args: ArgsListT } => ({ args: overload.args })),
  };
}

function relationDetailsFromSnapshot(relation: CurrentRelation) {
  return {
    kind: relation.kind,
    name: relation.name,
    target: relation.target,
    many: relation.many,
    ...(relation.member ? { member: relation.member } : {}),
  };
}

function currentClassDetails(snapshot: CurrentClass): ClassDetailsT {
  return parseClassDetails(JSON.parse(JSON.stringify({
    name: snapshot.name,
    extends: snapshot.extends,
    component: snapshot.component,
    usage: snapshot.usage,
    sourceFile: snapshot.sourceFile,
    modifiedAt: snapshot.modifiedAt,
    aliasType: snapshot.aliasType,
    methods: snapshot.methods.map(memberDetailsFromSnapshot),
    relations: snapshot.relations.map(relationDetailsFromSnapshot),
    state: snapshot.state,
  })) as unknown, logAndThrow);
}

export class MemoryClassRepository implements ClassRepository, TestInventoryRepository {
  readonly #projectRepositories: Map<string, MemoryClassRepository> = new Map<string, MemoryClassRepository>();
  readonly #registeredProjectNames: Set<string> = new Set<string>();
  readonly #repositoryScope: 'root' | 'project';
  readonly #classSnapshots: Map<string, CurrentClass> = new Map<string, CurrentClass>();
  readonly #classRevisions: Map<string, ClassRevision[]> = new Map<string, ClassRevision[]>();
  readonly #revisionIds: string[] = [];
  readonly #classGuids: Set<string> = new Set<string>();
  readonly #renamedNames: Set<string> = new Set<string>();
  #lastClassChange: DatabaseClassChange | undefined;
  readonly #tests: Map<string, TestRecord> = new Map<string, TestRecord>();
  readonly #scannedFolders: Map<string, ScannedFolderRecord> = new Map<string, ScannedFolderRecord>();
  constructor(repositoryScope: 'root' | 'project' = 'root') {
    this.#repositoryScope = repositoryScope;
  }
  private projectRepository(projectName: string, registerProject: boolean = false): MemoryClassRepository {
    if (this.#repositoryScope === 'project') return this;
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(projectName)) return logAndThrow(new Error('Invalid project name.'));
    if (registerProject) this.#registeredProjectNames.add(projectName);
    let repository: MemoryClassRepository | undefined = this.#projectRepositories.get(projectName);
    if (!repository) {
      repository = new MemoryClassRepository('project');
      this.#projectRepositories.set(projectName, repository);
    }
    return repository;
  }
  async getProjects(): Promise<string[]> {
    return Array.from(this.#registeredProjectNames).sort((left: string, right: string) => left.localeCompare(right));
  }
  async createProject(projectName: string): Promise<void> {
    if (this.#repositoryScope === 'project') return;
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(projectName)) return logAndThrow(new Error('Invalid project name.'));
    if (this.#registeredProjectNames.has(projectName)) return;
    this.#registeredProjectNames.add(projectName);
    this.#projectRepositories.set(projectName, new MemoryClassRepository('project'));
  }
  async getDetails(projectName: string, names: readonly string[]): Promise<ClassDetailsT[]> {
    const repository: MemoryClassRepository = this.projectRepository(projectName);
    if (repository !== this) return repository.getDetails('local', names);
    const result: ClassDetailsT[] = [];
    names.forEach((name: string) => {
      const snapshot: CurrentClass | undefined = this.#classSnapshots.get(name);
      if (snapshot) result.push(currentClassDetails(snapshot));
    });
    return result;
  }
  async getScannedFolders(projectName: string): Promise<ScannedFolderRecord[]> {
    const repository: MemoryClassRepository = this.projectRepository(projectName);
    if (repository !== this) return repository.getScannedFolders('local');
    return Array.from(this.#scannedFolders.values())
      .map(cloneScannedFolderRecord)
      .sort((left: ScannedFolderRecord, right: ScannedFolderRecord) => left.path.localeCompare(right.path));
  }
  async updateScannedFolders(projectName: string, folders: readonly string[]): Promise<void> {
    const repository: MemoryClassRepository = this.projectRepository(projectName, true);
    if (repository !== this) return repository.updateScannedFolders('local', folders);
    const scannedAt: string = new Date().toISOString();
    const currentFolders: Set<string> = new Set(folders);
    for (const path of currentFolders) this.#scannedFolders.set(path, { path, lastScanned: scannedAt });
    for (const [path, record] of this.#scannedFolders) {
      if (!currentFolders.has(path) && record.lastScanned) this.#scannedFolders.set(path, { path, removedOn: scannedAt });
    }
  }
  async updateClassSnapshots(projectName: string, classes: readonly ClassUpdate[], origin: ClassOrigin): Promise<void> {
    const repository: MemoryClassRepository = this.projectRepository(projectName, true);
    if (repository !== this) return repository.updateClassSnapshots('local', classes, origin);
    const staged: Map<string, RevisionResult> = new Map<string, RevisionResult>();
    const oldNames: Map<string, string> = new Map<string, string>();
    const deltas: DatabaseClassDelta[] = [];
    const when: string = new Date().toISOString();
    const involved: Set<string> = new Set<string>();
    for (const item of classes) {
      const names: string[] = item.renameOf ? [item.name, item.renameOf] : [item.name];
      for (const name of names) {
        if (involved.has(name)) logAndThrow(new InvalidClassRevisionError('Overlapping class updates.'));
        involved.add(name);
      }
    }
    const hasNewClass: boolean = classes.some((item: ClassUpdate) : unknown => !this.#classSnapshots.has(item.renameOf ?? item.name));
    for (const item of classes) {
      if (staged.has(item.name)) logAndThrow(new Error('Duplicate class name.'));
      const sourceName: string = item.renameOf ?? item.name;
      let previous: CurrentClass | undefined = this.#classSnapshots.get(sourceName);
      if (item.renameOf && (!previous || this.#classSnapshots.has(item.name) || this.#renamedNames.has(item.name))) logAndThrow(new InvalidClassRevisionError('Invalid class rename.'));
      if (!item.renameOf && this.#renamedNames.has(item.name)) logAndThrow(new InvalidClassRevisionError('Class name is reserved by a previous rename.'));
      if (item.state === 'deleted' && !previous) logAndThrow(new InvalidClassRevisionError('Cannot delete an unknown class.'));
      const result: RevisionResult = reviseClass(item, previous, origin, when);
      if (item.renameOf) oldNames.set(item.name, item.renameOf);
      if (!result.current.nonCryptoGuid) {
        let nonCryptoGuid: string = createNonCryptoGuid();
        while (this.#classGuids.has(nonCryptoGuid)) nonCryptoGuid = createNonCryptoGuid();
        result.current.nonCryptoGuid = nonCryptoGuid;
        this.#classGuids.add(nonCryptoGuid);
      }
      staged.set(item.name, result);
      if (!previous || result.changes.length > 0) {
        const delta: DatabaseClassDelta = {
          name: item.name,
          // UNTRUST-ALLOW-NULLISH: The comparison distinguishes a class with a stored prior snapshot from a newly inserted class when producing the database change record.
          status: classUpdateStatus(item.state, previous !== undefined),
          changes: result.changes,
        };
        if (item.renameOf) delta.renameOf = item.renameOf;
        deltas.push(delta);
      }
    }
    staged.forEach((result: RevisionResult, name: string) => {
      const oldName: string | undefined = oldNames.get(name);
      if (oldName) {
        const existing: ClassRevision[] | undefined = this.#classRevisions.get(oldName);
        if (existing) this.#classRevisions.set(name, existing);
        this.#classRevisions.delete(oldName);
        this.#classSnapshots.delete(oldName);
        this.#renamedNames.add(oldName);
      }
      this.#classSnapshots.set(name, cloneClassSnapshot(result.current));
      if (result.changes.length > 0 || !this.#classRevisions.has(name)) {
        const revisions: ClassRevision[] = this.#classRevisions.get(name) ?? [];
        revisions.push(JSON.parse(JSON.stringify({
          nonCryptoGuid: result.current.nonCryptoGuid,
          origin,
          when,
          changes: result.changes,
        })) as ClassRevision);
        this.#classRevisions.set(name, revisions);
      }
    });
    if (hasNewClass || Array.from(staged.values()).some((result: RevisionResult) : unknown => result.changes.length > 0)) {
      this.#revisionIds.unshift(origin.version);
      this.#lastClassChange = {
        origin: {
          kind: origin.kind,
          name: origin.name,
          version: origin.version,
        },
        changedAt: when,
        classes: deltas,
      };
    }
  }
  async getLastClassChange(projectName: string): Promise<DatabaseClassChange | undefined> {
    const repository: MemoryClassRepository = this.projectRepository(projectName);
    if (repository !== this) return repository.getLastClassChange('local');
    // UNTRUST-ALLOW-NULLISH: A new repository has no recorded class update; the optional result lets the API omit lastChange until an actual change has occurred.
    return this.#lastClassChange ? structuredClone(this.#lastClassChange) : undefined;
  }
  async getRevisionIds(projectName: string, howFarBack: number): Promise<string[]> {
    const repository: MemoryClassRepository = this.projectRepository(projectName);
    if (repository !== this) return repository.getRevisionIds('local', howFarBack);
    return this.#revisionIds.slice(0, howFarBack + 1);
  }
  async getClassSnapshots(projectName: string, component?: string): Promise<CurrentClass[]> {
    const repository: MemoryClassRepository = this.projectRepository(projectName);
    if (repository !== this) return repository.getClassSnapshots('local', component);
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
    return Array.from(this.#classSnapshots.values()).filter((item: CurrentClass) : unknown => component === undefined || item.component === component).map((item: CurrentClass) : CurrentClass => cloneClassSnapshot(item)).sort((left: CurrentClass, right: CurrentClass) => left.name.localeCompare(right.name));
  }
  async getClassHistory(projectName: string, names: readonly string[]): Promise<ClassHistory[]> {
    const repository: MemoryClassRepository = this.projectRepository(projectName);
    if (repository !== this) return repository.getClassHistory('local', names);
    const result: ClassHistory[] = [];
    names.forEach((name: string) => {
      const current: CurrentClass | undefined = this.#classSnapshots.get(name);
      const revisions: ClassRevision[] | undefined = this.#classRevisions.get(name);
      if (current && revisions) result.push(rebuildClassHistory(current, revisions));
    });
    return JSON.parse(JSON.stringify(result)) as ClassHistory[];
  }
  async getTests(projectName: string): Promise<TestRecord[]> {
    const repository: MemoryClassRepository = this.projectRepository(projectName);
    if (repository !== this) return repository.getTests('local');
    return Array.from(this.#tests.values(), (item: TestRecord) : TestRecord => structuredClone(item));
  }
  async getHistory(projectName: string, identifiers: readonly TestIdentifier[]): Promise<TestHistory[]> {
    const repository: MemoryClassRepository = this.projectRepository(projectName);
    if (repository !== this) return repository.getHistory('local', identifiers);
    const result: TestHistory[] = [];
    identifiers.forEach((item: TestIdentifier) => {
      const record: TestRecord | undefined = this.#tests.get(`${item.group}.${item.name}`);
      if (record) result.push(testRecordHistory(record));
    });
    return result;
  }
  async updateTests(projectName: string, tests: readonly TestDetails[]): Promise<void> {
    const repository: MemoryClassRepository = this.projectRepository(projectName, true);
    if (repository !== this) return repository.updateTests('local', tests);
    tests.forEach((item: TestDetails) => {
      const key: string = `${item.group}.${item.name}`;
      this.#tests.set(key, updateTestRecord(item, this.#tests.get(key)));
    });
  }
}

function cloneScannedFolderRecord(folder: ScannedFolderRecord): ScannedFolderRecord {
  if (folder.lastScanned !== undefined) return { path: folder.path, lastScanned: folder.lastScanned };
  if (folder.removedOn !== undefined) return { path: folder.path, removedOn: folder.removedOn };
  return { path: folder.path };
}
