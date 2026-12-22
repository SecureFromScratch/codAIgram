import { FieldValue, Firestore, Timestamp, type DocumentReference, type DocumentSnapshot } from '@google-cloud/firestore';
import { createHash } from 'node:crypto';
import { parseClassDetails, validateExposedCompositeType, vv_ClassMember } from '@codaigram/shared/class-types';
import type { ArgsListT, ClassMemberT } from '@codaigram/shared/class-types';
import { logAndThrow, logFirestoreOperationFailure } from './server_utils.js';
import { StorageError } from './storage-error.js';
import { ERROR_CODES } from './error-codes.js';
import type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { ClassRepository, ScannedFolderRecord, TestDetails, TestHistory, TestIdentifier, TestInventoryRepository, TestRecord } from './memory-repository.js';
import type { DatabaseClassChange, DatabaseClassDelta } from './memory-repository.js';
import { testRecordHistory, updateTestRecord } from './test-history.js';
import { classUpdateStatus, InvalidClassRevisionError, rebuildClassHistory, reviseClass } from './class-revision.js';
import { createNonCryptoGuid } from './non-crypto-guid.js';
import { parseStoredClassRevision, parseStoredClassRevisionEnvelope, parseStoredClassSnapshot, reduceStoredClassSnapshot } from './class-storage-schema.js';
import type { StoredClassSnapshotT } from './class-storage-schema.js';
import type { ClassHistory, ClassOrigin, ClassRevision, ClassUpdate, CurrentClass, CurrentMember, CurrentRelation, RevisionResult } from './class-revision.js';

export function createLocalFirestore(): Firestore {
  const host: string = process.env.FIRESTORE_EMULATOR_HOST ?? '';
  const projectId: string = process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCLOUD_PROJECT ?? '';
  if (!/^(localhost|127\.0\.0\.1):([1-9][0-9]{0,4})$/.test(host) || Number(host.split(':').at(1)) > 65535 || !projectId.trim()) {
    logAndThrow(new Error('Local Firestore requires FIRESTORE_EMULATOR_HOST on localhost and GOOGLE_CLOUD_PROJECT.'));
  }
  return new Firestore({ projectId });
}

function classMemberFromCurrent(member: CurrentMember): ClassMemberT {
  return vv_ClassMember.parse({
    name: member.name,
    overloads: member.overloads.map((overload) : ArgsListT => overload.args),
  });
}

function classRelationFromCurrent(relation: CurrentRelation) {
  return {
    kind: relation.kind,
    name: relation.name,
    target: relation.target,
    many: relation.many,
  };
}

function classDetailsFromCurrent(value: CurrentClass): ClassDetailsT {
  return parseClassDetails(JSON.parse(JSON.stringify({
    name: value.name,
    component: value.component,
    usage: value.usage,
    sourceFile: value.sourceFile,
    modifiedAt: value.modifiedAt,
    aliasType: value.aliasType,
    methods: value.methods.map(classMemberFromCurrent),
    relations: value.relations.map(classRelationFromCurrent),
    state: value.state,
  })) as unknown, logAndThrow);
}

function classDetailsFromStored(value: StoredClassSnapshotT): ClassDetailsT {
  return parseClassDetails({
    name: value.name.exposeUnchecked(),
    component: value.component === '' ? '' : value.component.exposeUnchecked(),
    usage: value.usage,
    sourceFile: value.sourceFile?.exposeUnchecked(),
    modifiedAt: value.modifiedAt?.exposeUnchecked(),
    aliasType: value.aliasType === undefined ? undefined : validateExposedCompositeType(value.aliasType, logAndThrow),
    methods: value.methods.map((member) => ({
      name: member.name === '' ? '' : member.name.exposeUnchecked(),
      overloads: member.overloads.map((overload) => ({
        args: overload.args.map((field) => ({
          arg: typeof field.arg === 'string' ? field.arg : field.arg.exposeUnchecked(),
          t: validateExposedCompositeType(field.t, logAndThrow),
        })),
      })),
    })),
    relations: value.relations.map((relation) => ({
      kind: relation.kind,
      name: relation.name === '' ? '' : relation.name.exposeUnchecked(),
      target: relation.target.exposeUnchecked(),
      many: relation.many,
      ...(relation.member !== undefined ? { member: relation.member.exposeUnchecked() } : {}),
    })),
    state: value.state,
  }, logAndThrow);
}

function isTestDetails(value: unknown): value is TestDetails {
  // UNTRUST-ALLOW-NULLISH: Firestore documents are untrusted persisted data; exclude null before inspecting any properties and returning a domain DTO.
    if (!(typeof value === 'object' && value !== null && 'group' in value && typeof value.group === 'string' && 'name' in value && typeof value.name === 'string' && 'description' in value && typeof value.description === 'string' && 'prompt' in value && typeof value.prompt === 'string')) return false;
    const validLocation = (location: unknown): boolean => typeof location === 'object' && location !== null && 'workspaceFolder' in location && typeof location.workspaceFolder === 'string' && 'path' in location && typeof location.path === 'string';
    return (!('flowFile' in value) || validLocation(value.flowFile)) && (!('sourceFile' in value) || validLocation(value.sourceFile)) && (!('modifiedAt' in value) || typeof value.modifiedAt === 'string') && (!('testType' in value) || value.testType === 'webapi' || value.testType === 'internalApi' || value.testType === 'playwright' || value.testType === 'vscodeApiMock' || value.testType === 'vscodeHostIntegration');
}

function storedTestRecord(value: unknown): TestRecord {
  if (!isTestDetails(value)) return logAndThrow(new Error('Stored test details are invalid.'));
  if ('lastChangedAt' in value && typeof value.lastChangedAt === 'string' && 'prompts' in value && Array.isArray(value.prompts) && 'descriptions' in value && Array.isArray(value.descriptions)) return value as TestRecord;
  // UNTRUST-ALLOW-NULLISH: Existing Firestore documents predate history storage and have no prior record; this explicitly creates their initial history at the persistence boundary.
  return updateTestRecord(value, undefined);
}

async function observeFirestoreOperation<T>(operation: string, pending: Promise<T>): Promise<T> {
  try {
    return await pending;
  } catch (error: unknown) {
    logFirestoreOperationFailure(operation, error);
    // UNTRUST-ALLOW-UNLOGGED-THROW: The Firestore failure has been recorded with its operation and nested transport cause; rethrowing preserves the existing API error handling and stack.
    throw error;
  }
}

export class FirestoreClassRepository implements ClassRepository, TestInventoryRepository {
  readonly #database: Firestore;
  readonly #collection: string;
  constructor(database: Firestore, collection: string = 'classes') { this.#database = database; this.#collection = collection; }
  #projectReference(projectName: string): DocumentReference {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(projectName)) return logAndThrow(new Error('Invalid project name.'));
    return this.#database.collection('projects').doc(projectName);
  }
  #collectionForProject(projectName: string, name: string): FirebaseFirestore.CollectionReference {
    return this.#projectReference(projectName).collection(name);
  }
  #scannedFolderDocumentId(folderPath: string): string {
    return createHash('sha256').update(folderPath).digest('hex');
  }
  async getProjects(): Promise<string[]> {
    const projectDocuments: DocumentReference[] = await observeFirestoreOperation('projects/list', this.#database.collection('projects').listDocuments());
    return projectDocuments
      .map((document: DocumentReference) : string => document.id)
      .filter((projectName: string) : unknown => /^[A-Za-z0-9_-]{1,100}$/.test(projectName))
      .sort((left: string, right: string) => left.localeCompare(right));
  }
  async createProject(projectName: string): Promise<void> {
    await observeFirestoreOperation('projects/create', this.#projectReference(projectName).set({ name: projectName }, { merge: true }));
  }
  async getScannedFolders(projectName: string): Promise<ScannedFolderRecord[]> {
    const snapshot: FirebaseFirestore.QuerySnapshot = await observeFirestoreOperation('scanned-folders/list', this.#collectionForProject(projectName, 'scanned_folders').get());
    const records: ScannedFolderRecord[] = [];
    for (const document of snapshot.docs) {
      const data: FirebaseFirestore.DocumentData = document.data();
      if (typeof data.path !== 'string') return logAndThrow(new Error('Stored scanned folder is invalid.'));
      if (data.lastScanned instanceof Timestamp) records.push({
        path: data.path,
        lastScanned: data.lastScanned.toDate().toISOString(),
      });
      else if (data.removedOn instanceof Timestamp) records.push({
        path: data.path,
        removedOn: data.removedOn.toDate().toISOString(),
      });
      else return logAndThrow(new Error('Stored scanned folder is invalid.'));
    }
    return records.sort((left: ScannedFolderRecord, right: ScannedFolderRecord) => left.path.localeCompare(right.path));
  }
  async updateScannedFolders(projectName: string, folders: readonly string[]): Promise<void> {
    await observeFirestoreOperation('scanned-folders/update', this.#database.runTransaction(async (transaction) : Promise<void> => {
      const collection: FirebaseFirestore.CollectionReference = this.#collectionForProject(projectName, 'scanned_folders');
      const existing: FirebaseFirestore.QuerySnapshot = await transaction.get(collection);
      const currentPaths: Set<string> = new Set(folders);
      const scannedAt: Timestamp = Timestamp.now();
      for (const document of existing.docs) {
        const data: FirebaseFirestore.DocumentData = document.data();
        if (typeof data.path !== 'string') return logAndThrow(new Error('Stored scanned folder is invalid.'));
        if (!currentPaths.has(data.path) && data.lastScanned instanceof Timestamp) transaction.set(document.ref, { path: data.path, removedOn: scannedAt });
      }
      for (const folderPath of currentPaths) {
        const reference: DocumentReference = collection.doc(this.#scannedFolderDocumentId(folderPath));
        transaction.set(reference, { path: folderPath, lastScanned: scannedAt });
      }
      transaction.set(this.#projectReference(projectName), { name: projectName }, { merge: true });
    }));
  }
  async getDetails(projectName: string, names: readonly string[]): Promise<ClassDetailsT[]> {
    const currentSnapshots: DocumentSnapshot[] = await observeFirestoreOperation('class-snapshots/details', Promise.all(names.map((name: string) : Promise<DocumentSnapshot<FirebaseFirestore.DocumentData, FirebaseFirestore.DocumentData>> => this.#collectionForProject(projectName, `${this.#collection}_snapshots`).doc(name).get())));
    const result: ClassDetailsT[] = [];
    for (let index: number = 0; index < currentSnapshots.length; index += 1) {
      const snapshot: DocumentSnapshot = currentSnapshots[index]!;
      if (!snapshot.exists) continue;
      const data: FirebaseFirestore.DocumentData | undefined = snapshot.data();
      if (!data) logAndThrow(new Error('Stored class snapshot is invalid.'));
      if (typeof data.renamedTo === 'string') continue;
      const storedClassSnapshot = parseStoredClassSnapshot(data.value, snapshot.id);
      if (storedClassSnapshot.name.exposeUnchecked() !== names.at(index)) logAndThrow(new Error('Stored class snapshot is invalid.'));
      result.push(classDetailsFromStored(storedClassSnapshot));
    }
    return result;
  }
  /*async getClasses(projectName: string, component?: string): Promise<ClassDetailsT[]> {
    const classes: CurrentClass[] = await this.getClassSnapshots(projectName, component);
    return classes.map(classDetailsFromCurrent);
  }*/
  async updateClassSnapshots(projectName: string, classes: readonly ClassUpdate[], origin: ClassOrigin): Promise<void> {
    const unique: Set<string> = new Set<string>();
    for (const item of classes) {
      if (unique.has(item.name)) logAndThrow(new Error('Duplicate class name.'));
      unique.add(item.name);
    }
    const involved: Set<string> = new Set<string>();
    for (const item of classes) {
      const names: string[] = item.renameOf ? [item.name, item.renameOf] : [item.name];
      for (const name of names) {
        if (involved.has(name)) logAndThrow(new InvalidClassRevisionError('Overlapping class updates.'));
        involved.add(name);
      }
    }
    await observeFirestoreOperation('classes/update-snapshots', this.#database.runTransaction(async (transaction) : Promise<void> => {
      const when: string = new Date().toISOString();
      const lastChangeReference: DocumentReference = this.#collectionForProject(projectName, `${this.#collection}_metadata`).doc('last_class_change');
      await transaction.get(lastChangeReference);
      const references: DocumentReference[] = classes.map((item: ClassUpdate) : DocumentReference<FirebaseFirestore.DocumentData, FirebaseFirestore.DocumentData> => this.#collectionForProject(projectName, `${this.#collection}_snapshots`).doc(item.name));
      const snapshots: DocumentSnapshot[] = await transaction.getAll(...references);
      const sourceReferences: DocumentReference[] = classes.map((item: ClassUpdate) : DocumentReference<FirebaseFirestore.DocumentData, FirebaseFirestore.DocumentData> => this.#collectionForProject(projectName, `${this.#collection}_snapshots`).doc(item.renameOf ?? item.name));
      const sourceSnapshots: DocumentSnapshot[] = await transaction.getAll(...sourceReferences);
      const staged: RevisionResult[] = [];
      for (let index: number = 0; index < classes.length; index += 1) {
        const item: ClassUpdate = classes[index]!;
        const data: FirebaseFirestore.DocumentData | undefined = sourceSnapshots[index]!.data();
        if (item.renameOf && (!data || data.renamedTo || snapshots[index]!.exists)) logAndThrow(new InvalidClassRevisionError('Invalid class rename.'));
        if (!item.renameOf && data?.renamedTo) logAndThrow(new InvalidClassRevisionError('Class name is reserved by a previous rename.'));
        // UNTRUST-ALLOW-NULLISH: A missing Firestore document has no prior class snapshot; undefined represents that legitimate first-update state for revision comparison.
        const previous: CurrentClass | undefined = data ? reduceStoredClassSnapshot(parseStoredClassSnapshot(data.value, sourceSnapshots[index]!.id), sourceSnapshots[index]!.id) : undefined;
        if (item.state === 'deleted' && !previous) logAndThrow(new InvalidClassRevisionError('Cannot delete an unknown class.'));
        if (previous && previous.name !== (item.renameOf ?? item.name)) logAndThrow(new Error('Stored class snapshot is invalid.'));
        const result: RevisionResult = reviseClass(item, previous, origin, when);
        staged.push(result);
      }
      const newGuids: string[] = [];
      for (const result of staged) {
        if (result.current.nonCryptoGuid) continue;
        const nonCryptoGuid: string = createNonCryptoGuid();
        if (newGuids.includes(nonCryptoGuid)) logAndThrow(new Error('Class identifier collision.'));
        result.current.nonCryptoGuid = nonCryptoGuid;
        newGuids.push(nonCryptoGuid);
      }
      const guidReferences: DocumentReference[] = newGuids.map((guid: string) : DocumentReference<FirebaseFirestore.DocumentData, FirebaseFirestore.DocumentData> => this.#collectionForProject(projectName, `${this.#collection}_class_guids`).doc(guid));
      if (guidReferences.length > 0) {
        const existingGuids: DocumentSnapshot[] = await transaction.getAll(...guidReferences);
        if (existingGuids.some((snapshot: DocumentSnapshot) : unknown => snapshot.exists)) logAndThrow(new Error('Class identifier collision.'));
        guidReferences.forEach((reference: DocumentReference) => transaction.create(reference, { allocated: true }));
      }
      if (staged.some((result: RevisionResult, index: number) : unknown => result.changes.length > 0 || !sourceSnapshots[index]!.exists)) {
        const revisionReference: DocumentReference = this.#collectionForProject(projectName, `${this.#collection}_revision_ids`).doc();
        transaction.set(revisionReference, { version: origin.version, when });
        const deltas: DatabaseClassDelta[] = [];
        for (let index: number = 0; index < staged.length; index += 1) {
          const result: RevisionResult = staged[index]!;
          const existed: boolean = sourceSnapshots[index]!.exists;
          const item: ClassUpdate = classes[index]!;
          if (existed && result.changes.length === 0) continue;
          const delta: DatabaseClassDelta = {
            name: result.current.name,
            status: classUpdateStatus(item.state, existed),
            changes: result.changes,
          };
          if (item.renameOf) delta.renameOf = item.renameOf;
          deltas.push(delta);
        }
        const cleanClasses: FirebaseFirestore.DocumentData[] = JSON.parse(JSON.stringify(deltas)) as FirebaseFirestore.DocumentData[];
        transaction.set(lastChangeReference, {
          origin,
          changedAt: FieldValue.serverTimestamp(),
          classes: cleanClasses,
        });
      }
      for (let index: number = 0; index < staged.length; index += 1) {
        const result: RevisionResult = staged[index]!;
        const data: FirebaseFirestore.DocumentData | undefined = sourceSnapshots[index]!.data();
        if (data && (!Number.isSafeInteger(data.revisionCount) || data.revisionCount < 1)) logAndThrow(new Error('Stored class snapshot is invalid.'));
        let ordinal: number = data ? data.revisionCount as number : 0;
        const historyName: string = data?.historyName ?? sourceSnapshots[index]!.id;
        if (!/^[A-Za-z_][A-Za-z0-9_]{0,99}$/.test(historyName)) logAndThrow(new Error('Stored class history location is invalid.'));
        if (result.changes.length === 0 && data) {
          // Preserve refreshed file metadata in the current snapshot without adding a semantic revision.
          const cleanCurrent: FirebaseFirestore.DocumentData = JSON.parse(JSON.stringify(result.current)) as FirebaseFirestore.DocumentData;
          transaction.update(references[index]!, { value: cleanCurrent });
          continue;
        }
        const revision: ClassRevision = { origin, when, changes: result.changes };
        if (result.current.nonCryptoGuid) revision.nonCryptoGuid = result.current.nonCryptoGuid;
        const cleanCurrent: FirebaseFirestore.DocumentData = JSON.parse(JSON.stringify(result.current)) as FirebaseFirestore.DocumentData;
        const cleanRevision: FirebaseFirestore.DocumentData = JSON.parse(JSON.stringify(revision)) as FirebaseFirestore.DocumentData;
        transaction.set(references[index]!, {
          value: cleanCurrent,
          revisionCount: ordinal + 1,
          historyName,
        });
        if (classes[index]!.renameOf) transaction.set(sourceReferences[index]!, { renamedTo: result.current.name });
        transaction.set(this.#collectionForProject(projectName, `${this.#collection}_snapshots`).doc(historyName).collection('revisions').doc(String(ordinal + 1).padStart(12, '0')), { ordinal: ordinal + 1, value: cleanRevision });
      }
      transaction.set(this.#projectReference(projectName), { name: projectName }, { merge: true });
    }));
  }
  async getLastClassChange(projectName: string): Promise<DatabaseClassChange | undefined> {
    const snapshot: DocumentSnapshot = await observeFirestoreOperation('classes/get-last-change', this.#collectionForProject(projectName, `${this.#collection}_metadata`).doc('last_class_change').get());
    // UNTRUST-ALLOW-NULLISH: A new or preexisting database may have no global change record; the optional return lets the API omit metadata until a tracked class update occurs.
    if (!snapshot.exists) return undefined;
    const data: FirebaseFirestore.DocumentData | undefined = snapshot.data();
    if (!data || !data.origin || !['scan', 'ai', 'user'].includes(data.origin.kind) || typeof data.origin.name !== 'string' || typeof data.origin.version !== 'string' || !(data.changedAt instanceof Timestamp)) return logAndThrow(new Error('Stored last class change is invalid.'));
    const result: DatabaseClassChange = {
      origin: {
        kind: data.origin.kind,
        name: data.origin.name,
        version: data.origin.version,
      },
      changedAt: data.changedAt.toDate().toISOString(),
    };
    if ('classes' in data) {
      if (!Array.isArray(data.classes)) return logAndThrow(new Error('Stored last class change is invalid.'));
      const deltas: DatabaseClassDelta[] = [];
      for (const item of data.classes) {
        if (!item || typeof item !== 'object' || !('name' in item) || typeof item.name !== 'string' || !('status' in item) || item.status !== 'added' && item.status !== 'modified' && item.status !== 'deleted' || !('changes' in item) || 'renameOf' in item && (typeof item.renameOf !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,99}$/.test(item.renameOf))) return logAndThrow(new Error('Stored last class change is invalid.'));
        const revision: ClassRevision = parseStoredClassRevision({
          origin: result.origin,
          when: result.changedAt,
          changes: item.changes,
        }, `last_class_change/${item.name}`);
        const delta: DatabaseClassDelta = {
          name: item.name,
          status: item.status,
          changes: revision.changes,
        };
        if ('renameOf' in item && typeof item.renameOf === 'string') delta.renameOf = item.renameOf;
        deltas.push(delta);
      }
      result.classes = deltas;
    }
    return result;
  }
  async getRevisionIds(projectName: string, howFarBack: number): Promise<string[]> {
    const snapshot: FirebaseFirestore.QuerySnapshot = await observeFirestoreOperation('classes/get-revision-ids', this.#collectionForProject(projectName, `${this.#collection}_revision_ids`).orderBy('when', 'desc').limit(howFarBack + 1).get());
    const versions: string[] = [];
    for (const document of snapshot.docs) {
      const data: FirebaseFirestore.DocumentData = document.data();
      if (typeof data.version !== 'string') return logAndThrow(new Error('Stored revision identifier is invalid.'));
      versions.push(data.version);
    }
    return versions;
  }
  async getClassSnapshots(projectName: string, component?: string): Promise<CurrentClass[]> {
    const snapshot: FirebaseFirestore.QuerySnapshot = await observeFirestoreOperation('classes/get-snapshots', this.#collectionForProject(projectName, `${this.#collection}_snapshots`).get());
    const classes: CurrentClass[] = [];
    for (const document of snapshot.docs) {
      if (typeof document.data().renamedTo === 'string') continue;
      const storedClassSnapshot = parseStoredClassSnapshot(document.data().value, document.id);
      const currentClassSnapshot: CurrentClass = reduceStoredClassSnapshot(storedClassSnapshot, document.id);
      if (currentClassSnapshot.name !== document.id) logAndThrow(new Error('Stored class snapshot is invalid.'));
// UNTRUST-ALLOW-NULLISH: This undefined state means the current parse or lookup produced no result, so callers can distinguish missing syntax or metadata from a valid empty value.
      if (component === undefined || currentClassSnapshot.component === component) classes.push(currentClassSnapshot);
    }
    return classes.sort((left: CurrentClass, right: CurrentClass) => left.name.localeCompare(right.name));
  }
  async getClassHistory(projectName: string, names: readonly string[]): Promise<ClassHistory[]> {
    const result: ClassHistory[] = [];
    for (let index: number = 0; index < names.length; index += 1) {
      const name: string = names[index]!;
      const reference: DocumentReference = this.#collectionForProject(projectName, `${this.#collection}_snapshots`).doc(name);
      const read: { found: false } | { found: true; value: ClassHistory } = await observeFirestoreOperation('classes/get-history', this.#database.runTransaction(async (transaction) : Promise<{ found: false; value?: never; } | { found: true; value: ClassHistory; }> => {
        const current: DocumentSnapshot = await transaction.get(reference);
        if (!current.exists) return { found: false as const };
        const data: FirebaseFirestore.DocumentData | undefined = current.data();
        if (data && typeof data.renamedTo === 'string') return { found: false as const };
        if (!data || !Number.isSafeInteger(data.revisionCount) || data.revisionCount < 1) return logAndThrow(new Error('Stored class snapshot is invalid.'));
        const historyName: string = data.historyName ?? name;
        if (!/^[A-Za-z_][A-Za-z0-9_]{0,99}$/.test(historyName)) return logAndThrow(new Error('Stored class history location is invalid.'));
        const revisions: FirebaseFirestore.QuerySnapshot = await transaction.get(this.#collectionForProject(projectName, `${this.#collection}_snapshots`).doc(historyName).collection('revisions').orderBy('ordinal'));
        if (revisions.size !== data.revisionCount) return logAndThrow(new StorageError(ERROR_CODES.CLASS_HISTORY_INCOMPLETE, 'Stored class history is incomplete.'));
        const storedClassSnapshot = parseStoredClassSnapshot(data.value, current.id);
        const currentClassSnapshot: CurrentClass = reduceStoredClassSnapshot(storedClassSnapshot, current.id);
        if (currentClassSnapshot.name !== name) return logAndThrow(new Error('Stored class snapshot is invalid.'));
        const history: ClassRevision[] = [];
        for (let ordinal: number = 0; ordinal < revisions.docs.length; ordinal += 1) {
          const item: FirebaseFirestore.QueryDocumentSnapshot = revisions.docs[ordinal]!;
          const revision: { ordinal: number; value: ClassRevision } = parseStoredClassRevisionEnvelope(item.data(), `${name}/revisions/${item.id}`);
          if (revision.ordinal !== ordinal + 1) return logAndThrow(new Error('Stored class history is invalid.'));
          if (currentClassSnapshot.nonCryptoGuid && revision.value.nonCryptoGuid && currentClassSnapshot.nonCryptoGuid !== revision.value.nonCryptoGuid) return logAndThrow(new Error('Stored class history identifier is invalid.'));
          history.push(revision.value);
        }
        return {
          found: true as const,
          value: rebuildClassHistory(currentClassSnapshot, history),
        };
      }));
      if (read.found) result.push(read.value);
    }
    return result;
  }
  async getTests(projectName: string): Promise<TestRecord[]> {
    const snapshots: FirebaseFirestore.QueryDocumentSnapshot[] = (await observeFirestoreOperation('tests/list', this.#collectionForProject(projectName, 'tests').orderBy('createdAt').get())).docs;
    return snapshots.map((snapshot: FirebaseFirestore.QueryDocumentSnapshot) : TestRecord => {
      const data: unknown = snapshot.data();
      return storedTestRecord(data);
    });
  }
  async getHistory(projectName: string, identifiers: readonly TestIdentifier[]): Promise<TestHistory[]> {
    const snapshots: DocumentSnapshot[] = await observeFirestoreOperation('tests/get-history', Promise.all(identifiers.map((item: TestIdentifier) : Promise<DocumentSnapshot<FirebaseFirestore.DocumentData, FirebaseFirestore.DocumentData>> => this.#collectionForProject(projectName, 'tests').doc(`${item.group}.${item.name}`).get())));
    const result: TestHistory[] = [];
    snapshots.forEach((snapshot: DocumentSnapshot) => { if (snapshot.exists) result.push(testRecordHistory(storedTestRecord(snapshot.data()))); });
    return result;
  }
  async updateTests(projectName: string, tests: readonly TestDetails[]): Promise<void> {
    await observeFirestoreOperation('tests/update', this.#database.runTransaction(async (transaction) : Promise<void> => {
      const documents: DocumentReference[] = tests.map((item: TestDetails) : DocumentReference<FirebaseFirestore.DocumentData, FirebaseFirestore.DocumentData> => this.#collectionForProject(projectName, 'tests').doc(`${item.group}.${item.name}`));
      const snapshots: DocumentSnapshot[] = await transaction.getAll(...documents);
      for (let index: number = 0; index < tests.length; index += 1) {
        const item: TestDetails = tests[index]!;
        const snapshot: DocumentSnapshot = snapshots[index]!;
        // UNTRUST-ALLOW-NULLISH: A missing document is an expected first insertion; the absence is checked before reading prior history or writing its replacement.
        const previous: TestRecord | undefined = snapshot.exists ? storedTestRecord(snapshot.data()) : undefined;
        const record: TestRecord = updateTestRecord(item, previous);
        if (!previous || previous.description !== item.description || previous.prompt !== item.prompt || previous.prompts.length !== record.prompts.length || JSON.stringify(previous.flowFile) !== JSON.stringify(record.flowFile) || JSON.stringify(previous.sourceFile) !== JSON.stringify(record.sourceFile) || previous.modifiedAt !== record.modifiedAt || previous.testType !== record.testType) {
          const data: FirebaseFirestore.DocumentData = {
            group: record.group,
            name: record.name,
            description: record.description,
            prompt: record.prompt,
            lastChangedAt: record.lastChangedAt,
            prompts: record.prompts,
            descriptions: record.descriptions,
          };
          if (record.flowFile) data.flowFile = record.flowFile;
          if (record.sourceFile) data.sourceFile = record.sourceFile;
          if (record.modifiedAt) data.modifiedAt = record.modifiedAt;
          if (record.testType) data.testType = record.testType;
          if (!snapshot.exists) data.createdAt = FieldValue.serverTimestamp();
          transaction.set(documents[index]!, data, { merge: true });
        }
      }
      transaction.set(this.#projectReference(projectName), { name: projectName }, { merge: true });
    }));
  }
}
