import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import { logAndThrow } from "../../logging.js";
interface Rectangle {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}
interface TextRow {
  readonly text: string;
  readonly rect: Rectangle;
}
interface DiagramText {
  readonly heading: string;
  readonly headingRect: Rectangle;
  readonly headerRect: Rectangle;
  readonly rows: readonly TextRow[];
  readonly sourceRect: Rectangle;
  readonly target: string;
  readonly targetRect: Rectangle;
  readonly targetBoxRect: Rectangle;
  readonly marker: readonly string[];
}
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title:
    "keeps diagram text on one line per item, fitting or ending in an ellipsis",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "add a test on all the text in the diagram - no text line wraps - they either fit or have an elipsis" },
    ],
  },
};
async function inspectDiagramText(
  headingName: string,
  expectedTarget: string,
): Promise<DiagramText> {
  return page.evaluate(inspectDiagramTextInBrowser, { heading: headingName, targetName: expectedTarget });
}

interface DiagramTextQuery {
  readonly heading: string;
  readonly targetName: string;
}

function inspectDiagramTextInBrowser(query: DiagramTextQuery): DiagramText {
  const { heading: expectedClassName, targetName }: DiagramTextQuery = query;
  const source: Element | undefined = [...document.querySelectorAll(
    ".joint-type-standard-headeredrectangle",
  )].find((item: Element) : unknown => item.getAttribute("data-class-name") === expectedClassName);
  const target: Element | undefined = [...document.querySelectorAll(
    ".joint-type-standard-rectangle",
  )].find((item: Element) : unknown => item.getAttribute("data-class-name") === targetName);
  if (!source || !target)
  window.logAndThrow(new Error("Expected both class boxes."));
  const heading: SVGTextElement = source.querySelectorAll("text").item(0);
  const body: SVGTextElement = source.querySelectorAll("text").item(1);
  const targetText: unknown = target.querySelector("text");
  const header: SVGRectElement = source.querySelectorAll("rect").item(1);
  const sourceBox: unknown = source.querySelector("rect");
  const targetBox: unknown = target.querySelector("rect");
  if (
      !heading ||
      !body ||
      !(targetText instanceof Element) ||
      !header ||
      !(sourceBox instanceof Element) ||
      !(targetBox instanceof Element)
    )
  window.logAndThrow(new Error("Diagram text or bounds are missing."));
  const rows: TextRow[] = [...body.querySelectorAll(":scope > tspan")].map(
    (row: Element) : { text: string; rect: DOMRect; } => ({
      text: row.textContent ?? '',
      rect: row.getBoundingClientRect(),
      }),
  );
  return {
    heading: heading.textContent ?? '',
    headingRect: heading.getBoundingClientRect(),
    headerRect: header.getBoundingClientRect(),
    rows,
    sourceRect: sourceBox.getBoundingClientRect(),
    target: targetText.textContent ?? '',
    targetRect: targetText.getBoundingClientRect(),
    targetBoxRect: targetBox.getBoundingClientRect(),
    marker: [...document.querySelectorAll(".joint-link text")].map(
      (text: Element) : string => text.textContent ?? '',
    ),
  };
}
function fitsOrIsEllipsized(shown: string, full: string): boolean {
  const visibleText: string = shown.replace(/^\u{26A1}/u, '');
  return (
    visibleText === full ||
    (visibleText.endsWith("…") && full.startsWith(visibleText.slice(0, -1)))
  );
}
async function verifyText(
  expectedHeading: string,
  expectedMembers: readonly string[],
  expectedTarget: string,
): Promise<void> {
  const actual: DiagramText = await inspectDiagramText(
    expectedHeading,
    expectedTarget,
  );
  const headingIsCompleteOrEllipsized: unknown = fitsOrIsEllipsized(actual.heading, expectedHeading);
  assert.ok(
    headingIsCompleteOrEllipsized,
    "heading is complete or ellipsized",
  );
  assert.equal(
    actual.rows.length,
    expectedMembers.length,
    "each source line has exactly one visual line",
  );
  {
    const indexedExpectedMemberLines: readonly [number, string][] = Array.from(
      expectedMembers.entries(),
    );
    for (
      let __entryIndex: number = 0;
      __entryIndex < indexedExpectedMemberLines.length;
      __entryIndex += 1
    ) {
      const [index, expected]: [number, string] = indexedExpectedMemberLines[__entryIndex]!;
      const row: TextRow | undefined = actual.rows[index];
      if (!row) logAndThrow(new Error("Expected text row."));
      const memberLineIsCompleteOrEllipsized: unknown = fitsOrIsEllipsized(row.text, expected);
       const memberLineEllipsisFailureMessage: string = `source line ${index + 1} is complete or ellipsized`;
      assert.ok(
        memberLineIsCompleteOrEllipsized,
        memberLineEllipsisFailureMessage,
      );
      const memberLineFitsInsideSourceBox: unknown = row.rect.left >= actual.sourceRect.left &&
          row.rect.right <= actual.sourceRect.right;
       const memberLineBoundsFailureMessage: string = `source line ${index + 1} fits`;
      assert.ok(
        memberLineFitsInsideSourceBox,
        memberLineBoundsFailureMessage,
      );
    }
  }
  const targetNameIsCompleteOrEllipsized: unknown = fitsOrIsEllipsized(actual.target, expectedTarget);
  assert.ok(
    targetNameIsCompleteOrEllipsized,
    "target name is complete or ellipsized",
  );
  const headingBoundsFitInsideHeader: unknown = actual.headingRect.left >= actual.headerRect.left &&
    actual.headingRect.right <= actual.headerRect.right;
  assert.ok(
    headingBoundsFitInsideHeader,
    "heading fits",
  );
  const targetNameBoundsFitInsideClassBox: unknown = actual.targetRect.left >= actual.targetBoxRect.left &&
    actual.targetRect.right <= actual.targetBoxRect.right;
  assert.ok(
    targetNameBoundsFitInsideClassBox,
    "target fits",
  );
  const ownershipNameAndMultiplicityAreVisible: unknown = actual.marker.includes("classes") && actual.marker.includes("*");
  assert.ok(
    ownershipNameAndMultiplicityAreVisible,
    "relationship name and multiplicity remain visible",
  );
}
export function registerTextEllipsisCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await verifyText(
      "ClassDiagram",
      ["addClass()", "addPartialClass()", "connectClasses()", "recalcLayout()"],
      "Class",
    );
    const heading: string =
      "VeryWideClassDiagramNameWithManyCharacters";
    const member: string =
      "anExtremelyLongMethodNameWithArguments(name: string)";
    const target: string =
      "AnotherVeryLongTargetClassName";
    await page
      .getByRole("textbox", { name: "Diagram text" })
      .fill(`${heading}\n  ${member}\nOWNS classes: ${target}[]`);
    await page.waitForFunction(
      () =>
      [...document.querySelectorAll(".joint-type-standard-headeredrectangle")].some(
        (element: Element) : unknown => element.getAttribute("data-class-name") === "VeryWideClassDiagramNameWithManyCharacters",
      ),
    );
    const editorPreservesFullMethodSignature: unknown = (
        (await page
          .getByRole("textbox", { name: "Diagram text" })
          .textContent()) ?? ""
      ).includes(member);
    assert.ok(
      editorPreservesFullMethodSignature,
      "editor preserves the full source",
    );
    await verifyText(
      heading,
      ["anExtremelyLongMethodNameWithArguments()"],
      target,
    );
  });
}
