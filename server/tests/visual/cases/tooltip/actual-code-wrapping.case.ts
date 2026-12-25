import type { RunningMockBridge } from '../../support/mock-bridge.js';
import assert from "node:assert/strict";
import type { Locator } from "playwright";
import { test } from "node:test";
import { logAndThrow } from '../../logging.js';
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { ClassDetailsT } from "../../../../dist/memory-repository.js";
import type { TestCaseMetadata } from "../../../test-case-metadata.js";
import { page, setVisualClasses } from "../../test-support.js";
import { removeMockBridgeConfig, startMockBridgeWithFolders, stopMockBridge } from "../../support/mock-bridge.js";
import { onlyForTests } from '@codaigram/shared/class-types';
import { Filepath } from '@codaigram/shared/file-and-path';


function measureActualCodeLayout(element: HTMLElement): ActualCodeLayout {
  const sourceElements: readonly HTMLElement[] = Array.from(element.querySelectorAll<HTMLElement>(".actual-code-line"));
  const sourceLines: string[] = [];
  for (const sourceElement of sourceElements) sourceLines.push(sourceElement.textContent ?? "");
  let bodyIndent: number = 3;
  for (let index: number = 1; index < sourceLines.length; index += 1) {
    const line: string = sourceLines[index] ?? "";
    if (sourceLines[index - 1]?.includes("{") && line.trim().length > 0) {
      bodyIndent = /^ */u.exec(line)?.[0].length ?? 3;
      break;
    }
  }
  const measuredLines: WrappedLine[] = [];
  for (let lineIndex: number = 0; lineIndex < sourceElements.length; lineIndex += 1) {
    const lineElement: HTMLElement = sourceElements[lineIndex]!;
    const line: string = sourceLines[lineIndex] ?? "";
    // UNTRUST-ALLOW-NULLISH: A source line without a text node is the malformed rendering this test must detect, so retain null and report the missing node explicitly.
    const textNode: ChildNode | null = lineElement.firstChild;
    if (!textNode || textNode.nodeType !== Node.TEXT_NODE) window.logAndThrow(new Error("Expected each source line to contain one text node."));
    const rows: MeasuredLineRow[] = [];
    let firstContentLeft: number = Number.NaN;
    let spaceWidth: number = Number.NaN;
    for (let characterIndex: number = 0; characterIndex < line.length; characterIndex += 1) {
      const range: Range = document.createRange();
      range.setStart(textNode, characterIndex);
      range.setEnd(textNode, characterIndex + 1);
      const rect: DOMRect = range.getBoundingClientRect();
      const character: string = line[characterIndex] ?? "";
      const row: MeasuredLineRow | undefined = rows.at(-1);
      if (row && Math.abs(row.top - rect.top) < 1) {
        row.text += character;
        row.endIndex = characterIndex;
      } else {
        rows.push({
          text: character,
          startIndex: characterIndex,
          endIndex: characterIndex,
          left: rect.left,
          top: rect.top
        });
      }
      if (!Number.isFinite(firstContentLeft) && character.trim().length > 0) firstContentLeft = rect.left;
      if (!Number.isFinite(spaceWidth) && character === " " && rect.width > 0) spaceWidth = rect.width;
    }
    measuredLines.push({ source: line, firstContentLeft, spaceWidth, rows });
  }
  return {
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    bodyIndent,
    lines: measuredLines,
  };
}

async function extractedServerTestCallback028(connectionUrl: string): Promise<void> {
  const app: { connectToVscodeBridge?: (url: string) => Promise<void> } | undefined =
          (window as Window & {
            __app?: { connectToVscodeBridge?: (url: string) => Promise<void> } }).__app;
  const connect: ((url: string) => Promise<void>) | undefined = app?.connectToVscodeBridge;
  if (!connect) window.logAndThrow(new Error("The development bridge connection hook is unavailable."));
  await connect(connectionUrl);
}



interface VisualLine {
  readonly text: string;
  readonly startIndex: number;
  readonly endIndex: number;
  readonly left: number;
}

interface MeasuredLineRow {
  text: string;
  startIndex: number;
  endIndex: number;
  left: number;
  top: number;
}

interface WrappedLine {
  readonly source: string;
  readonly firstContentLeft: number;
  readonly spaceWidth: number;
  readonly rows: readonly VisualLine[];
}

interface ActualCodeLayout {
  readonly clientWidth: number;
  readonly scrollWidth: number;
  readonly bodyIndent: number;
  readonly lines: readonly WrappedLine[];
}

const CLASS_NAME: string = "WrappedSource";
const WORKSPACE_ROOT: string = resolve("codAIgram-bridge/tests/mock-get-code-project-one");
const ACTUAL_SOURCE: string = [
  "class WrappedSource {",
  "  public readonly description: string = \"This sentence has many words and should wrap at the nearest previous space instead of overflowing past the tooltip edge\";",
  "  public readonly identifier: string = \"ABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZ\";",
  "}",
].join("\n");

const CLASS: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
  name: CLASS_NAME,
  component: '',
  methods: [{ name: "run", overloads: [{ args: [] }] }],
  relations: [],
  sourceFile: "src/wrapped-source.ts",
  modifiedAt: "2026-11-22T09:00:00.000Z",
});

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "wraps long fetched source lines and indents continuation lines in the class tooltip",
  testType: 'playwright',
  prompt: {
    availability: "available",
    history: [{ when: "2026/11/25 00:00", text: "add a visual test: if class's fetched code has lines exceeding the tooltips width, those lines are warpped - lines are cut at nearest previous space (word wrapping) or at character if not possible. wrapped lines are indented on more level then the line they are for (indent level can be determined by indent after opening brace, if existing, defaulting to 3 spaces." }],
  },
};

export function registerActualCodeWrappingCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses([CLASS]);
    await page.reload();

    const className: Locator = page.locator(`[data-class-name="${CLASS_NAME}"] text[joint-selector="headerText"]`);
    await className.waitFor();

    const mockBridge: RunningMockBridge = await startMockBridgeWithFolders([
      {
        name: "mock-get-code-project-one",
        uri: pathToFileURL(WORKSPACE_ROOT).href,
        index: 0 },
    ], 0, [], [{
      projectName: "mock-project",
      expectedWorkFolders: [WORKSPACE_ROOT.replace(/\\/g, "/")],
      filepath: CLASS.sourceFile instanceof Filepath ? CLASS.sourceFile.exposeUnchecked() : '',
      typeName: CLASS_NAME,
      code: ACTUAL_SOURCE,
    }]);

    try {
      await page.evaluate(extractedServerTestCallback028, mockBridge.connectionUrl);
      await page.waitForFunction(() => (window as Window & { __app?: { isVscodeBridgeConnected?: () => boolean } }).__app?.isVscodeBridgeConnected?.() === true);
      await className.click({ button: "right" });
      await page.getByRole("menu", { name: "Class actions" })
        .getByRole("menuitemcheckbox", { name: "Show actual code" })
        .click();
      await page.mouse.move(0, 0);
      await className.hover();

      const tooltip: Locator = page.getByRole("tooltip");
      const codeBlock: Locator = tooltip.locator("pre.actual-code-snippet");
      await codeBlock.waitFor();
      const renderedActualSource: unknown = await codeBlock.textContent();
      assert.equal(renderedActualSource, ACTUAL_SOURCE);

      const layout: ActualCodeLayout = await codeBlock.evaluate(measureActualCodeLayout);
      let descriptionLine: WrappedLine | undefined;
      let identifierLine: WrappedLine | undefined;
      for (const line of layout.lines) {
        if (line.source.includes("description:")) descriptionLine = line;
        if (line.source.includes("identifier:")) identifierLine = line;
      }
      assert.ok(descriptionLine);
      assert.ok(identifierLine);
      const tooltipHasVisibleWidth: unknown = layout.clientWidth > 0;
      assert.ok(tooltipHasVisibleWidth);
      const wrappedSourceFitsTooltipWidth: unknown = layout.scrollWidth <= layout.clientWidth;
      const sourceOverflowFailureMessage: string = `long source lines must wrap inside the tooltip width (scrollWidth=${layout.scrollWidth}, clientWidth=${layout.clientWidth})`;
      assert.ok(
        wrappedSourceFitsTooltipWidth,
        sourceOverflowFailureMessage,
      );
      const descriptionLineHasWrappedRows: unknown = descriptionLine.rows.length > 1;
      assert.ok(descriptionLineHasWrappedRows, "the line with spaces must wrap");
      const longIdentifierHasWrappedRows: unknown = identifierLine.rows.length > 1;
      assert.ok(longIdentifierHasWrappedRows, "the long unbroken identifier must wrap at character boundaries");
      const longIdentifier: string = "ABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZ";
      const longIdentifierStart: number = identifierLine.source.indexOf(longIdentifier);
      const longIdentifierEnd: number = longIdentifierStart + longIdentifier.length - 1;
      const identifierRows: readonly VisualLine[] = identifierLine.rows.filter((row: VisualLine) : unknown => row.endIndex >= longIdentifierStart && row.startIndex <= longIdentifierEnd);
      const longIdentifierSplitsAcrossVisualRows: unknown = longIdentifierStart >= 0 && identifierRows.length > 1;
      assert.ok(longIdentifierSplitsAcrossVisualRows, "the unbroken identifier itself must split at character boundaries");

      const continuationIndent: number = layout.bodyIndent * (descriptionLine.spaceWidth || 1);
      const wrappedLines: readonly WrappedLine[] = [descriptionLine, identifierLine];
      for (const line of wrappedLines) {
        const firstRow: VisualLine | undefined = line.rows.at(0);
        assert.ok(firstRow);
        for (const row of line.rows.slice(1)) {
          const wrappedContinuationHasExtraIndent: unknown = row.left >= line.firstContentLeft + continuationIndent - 1;
          assert.ok(wrappedContinuationHasExtraIndent, "wrapped continuation lines must be indented one additional body-indent level");
        }
      }

      for (let rowIndex: number = 1; rowIndex < descriptionLine.rows.length; rowIndex += 1) {
        const previousRow: VisualLine | undefined = descriptionLine.rows[rowIndex - 1];
        const currentRow: VisualLine | undefined = descriptionLine.rows[rowIndex];
        if (!previousRow || !currentRow) logAndThrow(new Error("Expected adjacent wrapped description rows."));
        const previousCharacter: string = descriptionLine.source[previousRow.endIndex] ?? "";
        const currentCharacter: string = descriptionLine.source[currentRow.startIndex] ?? "";
        const descriptionWrapTouchesWhitespace: unknown = /\s/u.test(previousCharacter) || /\s/u.test(currentCharacter);
        assert.ok(descriptionWrapTouchesWhitespace, "word wrapping should break at a nearby space when one is available");
      }
    } finally {
      await page.reload();
      await stopMockBridge(mockBridge.process);
      removeMockBridgeConfig(mockBridge.configPath);
    }
  });
}
