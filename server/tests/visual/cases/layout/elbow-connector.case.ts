import { GenerifiedCodingIdentifier, type ClassDetailsT } from '@codaigram/shared/class-types';
import type { Locator } from "playwright";
import type { TestCaseMetadata } from "../../../test-case-metadata.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { page, setVisualClasses, VISUAL_CLASSES } from "../../test-support.js";
import { onlyForTests } from '@codaigram/shared/class-types';
import type { Result } from 'neverthrow';

type ParsedCodingIdentifierResultT = Result<GenerifiedCodingIdentifier, Error>;


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "routes class connectors with right-angle elbows",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [
      { when: "2026/11/15 23:42", text: "add a test - connectors of type elbow lines (assuming that is supported by the graph lib)." },
    ],
  },
};

export function registerElbowConnectorCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(VISUAL_CLASSES.map(renameDiagramClass));
    await page.reload();
    const line: Locator = page.locator('.joint-link path[joint-selector="line"]');
    await line.waitFor();
    const points: ConnectorPoint[] = await line.evaluate(readConnectorPointsInBrowser);
    const connectorHasAtLeastOneElbow: boolean = points.length >= 3;
    assert.ok(connectorHasAtLeastOneElbow, "the connector should have at least one elbow");
    for (let index: number = 1; index < points.length; index += 1) {
      const previous: { x: number; y: number } = points[index - 1]!;
      const current: { x: number; y: number } = points[index]!;
      const connectorSegmentIsOrthogonal: boolean = previous.x === current.x || previous.y === current.y;
      assert.ok(connectorSegmentIsOrthogonal, "every connector segment should be horizontal or vertical");
    }
  });
}

interface ConnectorPoint {
  readonly x: number;
  readonly y: number;
}

function renameDiagramClass(item: ClassDetailsT): ClassDetailsT {
  if (item.name.exposeUnchecked() !== "ClassDiagram") return item;
  const renamedName: ParsedCodingIdentifierResultT = GenerifiedCodingIdentifier.tryParse("AClassDiagram");
  if (!renamedName.isOk()) assert.fail(renamedName.error.message);
  const renamed: ClassDetailsT = {
    name: renamedName.value,
    component: item.component,
    sourceFile: item.sourceFile,
    methods: item.methods,
    relations: item.relations,
    ...(item.usage ? { usage: item.usage } : {}),
    ...(item.modifiedAt ? { modifiedAt: item.modifiedAt } : {}),
    ...(item.state ? { state: item.state } : {}),
    ...(item.aliasType !== undefined ? { aliasType: item.aliasType } : {}),
  };
  return renamed;
}

function readConnectorPointsInBrowser(element: SVGPathElement): ConnectorPoint[] {
  const path: string = element.getAttribute("d") ?? "";
  const commands: string[] = path.match(/[A-Za-z][^A-Za-z]*/g) ?? [];
  if (commands.some((command: string): boolean => !/^[ML]/i.test(command.trim()))) return [];
  return commands.map((command: string): ConnectorPoint => {
    const coordinates: number[] = (command.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    return { x: coordinates[0] ?? NaN, y: coordinates[1] ?? NaN };
  });
}
