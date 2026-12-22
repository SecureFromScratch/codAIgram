import type { ClassDetailsT } from '@codaigram/shared/class-types';
export type { ClassDetailsT } from '@codaigram/shared/class-types';
import type { WorkspaceRelativeFile, TestTypeT } from '@codaigram/shared/model/test';
import type { ClassChangeT, ClassHistory, ClassOrigin, ClassUpdate, CurrentClass } from './class-revision.js';

export interface DatabaseClassDelta {
  name: string;
  status: 'added' | 'modified' | 'deleted';
  renameOf?: string;
  changes: ClassChangeT[];
}

export interface DatabaseClassChange {
  origin: ClassOrigin;
  changedAt: string;
  classes?: DatabaseClassDelta[];
}

export interface ScannedFolderRecord {
  readonly path: string;
  readonly lastScanned?: string;
  readonly removedOn?: string;
}

export interface ClassRepository {
  getProjects(): Promise<string[]>;
  createProject(projectName: string): Promise<void>;
  getDetails(projectName: string, names: readonly string[]): Promise<ClassDetailsT[]>;
  getClassSnapshots(projectName: string, component?: string): Promise<CurrentClass[]>;
  getClassHistory(projectName: string, names: readonly string[]): Promise<ClassHistory[]>;
  getRevisionIds(projectName: string, howFarBack: number): Promise<string[]>;
  getLastClassChange(projectName: string): Promise<DatabaseClassChange | undefined>;
  updateClassSnapshots(projectName: string, classes: readonly ClassUpdate[], origin: ClassOrigin): Promise<void>;
  getScannedFolders(projectName: string): Promise<ScannedFolderRecord[]>;
  updateScannedFolders(projectName: string, folders: readonly string[]): Promise<void>;
}

export interface TestDetails {
  group: string;
  name: string;
  description: string;
  prompt: string;
  testType?: TestTypeT;
  prompts?: TestChange[];
  flowFile?: WorkspaceRelativeFile;
  sourceFile?: WorkspaceRelativeFile;
  modifiedAt?: string;
}

export interface TestIdentifier {
  group: string;
  name: string;
}

export interface TestChange {
  when: string;
  text: string;
}

export interface TestHistory extends TestIdentifier {
  prompts: TestChange[];
  descriptions: TestChange[];
}

export interface TestRecord extends TestDetails {
  lastChangedAt: string;
  prompts: TestChange[];
  descriptions: TestChange[];
}

export interface TestInventoryRepository {
  getTests(projectName: string): Promise<TestRecord[]>;
  getHistory(projectName: string, identifiers: readonly TestIdentifier[]): Promise<TestHistory[]>;
  updateTests(projectName: string, tests: readonly TestDetails[]): Promise<void>;
}
