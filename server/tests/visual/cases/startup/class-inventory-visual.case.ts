import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { Locator } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { onlyForTests, TypeExpression, StringLiteral, GenerifiedCodingIdentifier, type ClassDetailsT, type ClassMemberArgumentT, type ClassMemberT, type ClassRelationT, type CompositeTypeValueT } from '@codaigram/shared/class-types';
import { CodingIdentifier } from '@untrust/vv/prebuilt';
import { JsonMap } from '@untrust/vv/zod';
import { page, setVisualClasses } from '../../test-support.js';
import { logAndThrow, logVisualEvent } from '../../logging.js';

function extractedServerTestCallback017(element: Element, names: { source: string; target: string; }): boolean {
  // UNTRUST-ALLOW-NULLISH: The browser SVG query may not find its connector path until rendering completes; returning false avoids dereferencing an absent graphical element.
  const line: SVGPathElement | null = element.querySelector('path[joint-selector="line"]');
  // UNTRUST-ALLOW-NULLISH: The source class element can be absent when the generated graph is incomplete, which is a failed visual assertion rather than a reason to dereference it.
  const source: Element | null = document.querySelector(`[data-class-name="${names.source}"]`);
  // UNTRUST-ALLOW-NULLISH: The target class element can be absent when the generated graph is incomplete, which is a failed visual assertion rather than a reason to dereference it.
  const target: Element | null = document.querySelector(`[data-class-name="${names.target}"]`);
  // UNTRUST-ALLOW-NULLISH: SVG getScreenCTM can return null for detached or non-rendered paths; this check treats such a connector as not connected.
  const transform: DOMMatrix | null = line?.getScreenCTM() ?? null;
  if (!line || !source || !target || !transform) return false;
  const start: DOMPoint = line.getPointAtLength(0).matrixTransform(transform);
  const end: DOMPoint = line.getPointAtLength(line.getTotalLength()).matrixTransform(transform);
  const near: (point: DOMPoint, box: DOMRect) => boolean = (point, box): boolean => point.x >= box.left - 20 && point.x <= box.right + 20 && point.y >= box.top - 20 && point.y <= box.bottom + 20;
  return near(start, source.getBoundingClientRect()) && near(end, target.getBoundingClientRect());
}



export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'shows every supplied class, member, relationship, and selected editor definition',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: "2026/11/15 09:35", text: "a new test with this content.\nfor each class in the content - find it in the visual.\ncheck that the visual displays its \"methods\" and a connectors for relationships.\ndouble-click it - check that it's textual representation matches." },
    ],
  }
};

function expectedType(typeDescription: CompositeTypeValueT): string {
  if (typeDescription instanceof TypeExpression) return typeDescription.exposeUnchecked();
  if (Array.isArray(typeDescription)) return typeDescription.map((unionLiteral: StringLiteral) : string => `'${unionLiteral.exposeUnchecked()}'`).join(' | ');
  return `{ ${Array.from((typeDescription as JsonMap<CodingIdentifier, CompositeTypeValueT>).entries(), ([propertyName, propertyType]: readonly [CodingIdentifier, CompositeTypeValueT]) : string => `${propertyName.exposeUnchecked()}: ${expectedType(propertyType)}`).join(', ')} }`;
}

function expectedMemberLines(member: ClassMemberT): string[] {
  return member.overloads.map((overload): string => expectedOverloadLine(member, overload.args));
}

function expectedOverloadLine(member: ClassMemberT, args: readonly ClassMemberArgumentT[]): string {
  const first: ClassMemberArgumentT | undefined = args.at(0);
  const memberName: string = identifierText(member.name);
  const firstArgumentName: string = first ? identifierText(first.arg) : '';
  if (first && ['+RO', '+RW', '+GET', '+SET', '+PROP'].includes(firstArgumentName)) return `  ${memberName}: ${expectedType(first.t)}`;
  const returnType: ClassMemberArgumentT | false = args.find((field): boolean => field.arg === '+RET') || false;
  const parameters: readonly ClassMemberArgumentT[] = returnType ? args.slice(1) : args;
  const callable: string = `  ${memberName}(${parameters.map((field): string => `${identifierText(field.arg)}: ${expectedType(field.t)}`).join(', ')})`;
  return returnType ? `${callable} => ${expectedType(returnType.t)}` : callable;
}

function expectedDsl(details: ClassDetailsT): string {
  return [details.name.exposeUnchecked(), ...details.methods.flatMap(expectedMemberLines), ...details.relations.map((relation: ClassRelationT) : string => `${relation.kind} ${identifierText(relation.name)}: ${relation.target.exposeUnchecked()}${relation.many ? '[]' : ''}`)].join('\n');
}

function identifierText(value: CodingIdentifier | GenerifiedCodingIdentifier | string): string { return value instanceof CodingIdentifier || value instanceof GenerifiedCodingIdentifier ? value.exposeUnchecked() : value; }

async function checkClass(details: ClassDetailsT, failures: string[]): Promise<void> {
  await page.reload();
  const className: string = details.name.exposeUnchecked();
  await page.locator(`[data-class-name="${className}"]`).waitFor();
  const box: Locator = page.locator(`[data-class-name="${className}"]`);
  try {
     const renderedClassBoxCount: number = await box.count();
     const classBoxCountMessage: string = `${className}: expected one class box`;
     assert.equal(renderedClassBoxCount, 1, classBoxCountMessage);
    const boxText: string = await box.textContent() ?? '';
    for (const member of details.methods) {
      const memberName: string = identifierText(member.name);
      if (!boxText.includes(memberName)) failures.push(`${className}: visual box is missing member ${memberName}`);
    }
    for (const relation of details.relations) {
      const targetName: string = relation.target.exposeUnchecked();
      const relationName: string = identifierText(relation.name);
      if (await page.locator(`[data-class-name="${targetName}"]`).count() !== 1) failures.push(`${className}: missing relationship target ${targetName}`);
      const connector: Locator = page.locator('.joint-link').filter({
        has: page.locator('text').getByText(relationName, { exact: true }) 
      });
      if (await connector.count() !== 1) failures.push(`${className}: missing connector ${relationName}`);
      else {
        if (await connector.locator('text').getByText('*', { exact: true }).count() !== (relation.many ? 1 : 0)) failures.push(`${className}.${relationName}: incorrect multiplicity`);
        const connected: boolean = await connector.evaluate(extractedServerTestCallback017, { source: className, target: targetName });
        if (!connected) failures.push(`${className}.${relationName}: connector does not join ${targetName}`);
      }
    }
  } catch (error: unknown) {
    console.error('Visual class check failed:', error);
    logVisualEvent('ERROR', `${details.name}: ${error instanceof Error ? error.message : String(error)}`);
    failures.push(`${className} visual: ${error instanceof Error ? error.message : String(error)}`);
  }
  try {
    await box.dblclick({ timeout: 1500 });
    const expected: string = expectedDsl(details);
    await page.waitForFunction((value: string) => Array.from(document.querySelectorAll('.cm-content .cm-line')).map((line: Element) : string => line.textContent).join('\n') === value, expected, { timeout: 1500 });
    const actual: string = (await page.locator('.cm-content .cm-line').allTextContents()).join('\n');
    assert.equal(actual, expected);
  } catch (error: unknown) {
    console.error('Visual editor check failed:', error);
    const actual: string = (await page.locator('.cm-content .cm-line').allTextContents()).join('\n');
    logVisualEvent('ERROR', `${className} editor mismatch: actual=${JSON.stringify(actual)}; ${error instanceof Error ? error.message : String(error)}`);
    failures.push(`${className} editor: expected ${JSON.stringify(expectedDsl(details))}; actual ${JSON.stringify(actual)}`);
  }
}

export function registerClassInventoryVisualCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const data: unknown = JSON.parse(readFileSync('server/tests/visual/fixtures/class-inventory.json', 'utf8'));
    if (!Array.isArray(data)) return logAndThrow(new Error('Invalid class inventory test fixture.'));
    const classes: ClassDetailsT[] = data.map((item: unknown) : ClassDetailsT => onlyForTests.vv_ClassDetails.parse(item));
    await setVisualClasses(classes);
    const failures: string[] = [];
    for (let index: number = 0; index < classes.length; index += 1) {
      await checkClass(classes[index]!, failures);
    }
     const expectedVisualVerificationFailures: string[] = [];
     const visualVerificationFailureMessage: string = failures.join('\n');
     assert.deepEqual(failures, expectedVisualVerificationFailures, visualVerificationFailureMessage);
  });
}
