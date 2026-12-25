import type { TestChange, TestDetails, TestHistory, TestRecord } from './memory-repository.js';
import type { WorkspaceRelativeFile, TestTypeT } from '@codaigram/shared/model/test';

export function updateTestRecord(test: TestDetails, previous: TestRecord | undefined): TestRecord {
  const when: string = new Date().toISOString();
  const prompts: TestChange[] = previous ? structuredClone(previous.prompts) : [];
  const known: Set<string> = new Set(prompts.map((item: TestChange) : string => JSON.stringify([item.when, item.text])));
  for (const item of test.prompts ?? []) {
    const key: string = JSON.stringify([item.when, item.text]);
    if (!known.has(key)) {
      known.add(key);
      prompts.push({ when: item.when, text: item.text });
    }
  }
  if (test.prompt && (!previous || previous.prompt !== test.prompt) && !(test.prompts ?? []).some((item: TestChange) : unknown => item.text === test.prompt)) {
    prompts.push({ when, text: test.prompt });
  }
  const currentFlowFile: WorkspaceRelativeFile | undefined = test.flowFile ?? previous?.flowFile;
  const currentSourceFile: WorkspaceRelativeFile | undefined = test.sourceFile ?? previous?.sourceFile;
  const currentModifiedAt: string | undefined = test.modifiedAt ?? previous?.modifiedAt;
  const currentTestType: TestTypeT | undefined = test.testType ?? previous?.testType;
  const contentUnchanged: boolean = Boolean(previous && previous.description === test.description && previous.prompt === test.prompt && prompts.length === previous.prompts.length);
  const metadataUnchanged: boolean = Boolean(previous && JSON.stringify(previous.flowFile) === JSON.stringify(currentFlowFile) && JSON.stringify(previous.sourceFile) === JSON.stringify(currentSourceFile) && previous.modifiedAt === currentModifiedAt && previous.testType === currentTestType);
  if (previous && contentUnchanged) {
    if (metadataUnchanged) return structuredClone(previous);
    const record: TestRecord = structuredClone(previous);
    if (currentFlowFile) record.flowFile = structuredClone(currentFlowFile);
    if (currentSourceFile) record.sourceFile = structuredClone(currentSourceFile);
    if (currentModifiedAt) record.modifiedAt = currentModifiedAt;
    if (currentTestType) record.testType = currentTestType;
    return record;
  }
  const result: TestRecord = {
    group: test.group,
    name: test.name,
    description: test.description,
    prompt: test.prompt,
    lastChangedAt: when,
    prompts,
    descriptions: previous && previous.description === test.description ? previous.descriptions : [...(previous?.descriptions ?? []), { when, text: test.description }],
  };
  if (currentFlowFile) result.flowFile = structuredClone(currentFlowFile);
  if (currentSourceFile) result.sourceFile = structuredClone(currentSourceFile);
  if (currentModifiedAt) result.modifiedAt = currentModifiedAt;
  if (currentTestType) result.testType = currentTestType;
  return result;
}

export function testRecordHistory(record: TestRecord): TestHistory {
  return structuredClone({
    group: record.group,
    name: record.name,
    prompts: record.prompts,
    descriptions: record.descriptions,
  });
}
