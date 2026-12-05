import { page } from "../test-support.js";
interface Bounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}
interface DiagramInspection {
  readonly header: Bounds;
  readonly box: Bounds;
  readonly headerText: Bounds;
  readonly bodyText: Bounds;
  readonly headerValue: Node["textContent"];
  readonly memberPanelText: string;
  readonly inHeader: readonly Node["textContent"][];
  readonly target: Bounds;
}
interface DiagramInspectionNames {
  readonly sourceName: string;
  readonly targetName: string;
}
export async function inspectDiagram(
  sourceClassName: string,
  targetClassName: string,
): Promise<DiagramInspection> {
  return page.evaluate(inspectDiagramInBrowser, {
    sourceName: sourceClassName,
    targetName: targetClassName,
  });
}

function inspectDiagramInBrowser(names: DiagramInspectionNames): DiagramInspection {
    const { sourceName, targetName }: DiagramInspectionNames = names;
    const source: ReturnType<Document["querySelector"]> = document.querySelector(
      `[data-class-name="${sourceName}"]`,
    );
    const target: ReturnType<Document["querySelector"]> = document.querySelector(
      `[data-class-name="${targetName}"]`,
    );
    if (!source || !target)
      window.logAndThrow(new Error("Expected both class boxes."));
    const rectangles: NodeListOf<SVGRectElement> =
      source.querySelectorAll("rect");
    const text: NodeListOf<SVGTextElement> = source.querySelectorAll("text");
    if (rectangles.length !== 2 || text.length !== 2)
      window.logAndThrow(new Error("Expected a class body, header and two text areas."));
    const bodyRectangle: SVGRectElement = rectangles.item(0);
    const headerRectangle: SVGRectElement = rectangles.item(1);
    const headerText: SVGTextElement = text.item(0);
    const bodyText: SVGTextElement = text.item(1);
    if (
      !bodyRectangle ||
      !headerRectangle ||
      !headerText ||
      !bodyText
    )
      window.logAndThrow(new Error("Expected a complete class box."));
    function bounds(element: Element): Bounds {
      const rectangle: DOMRect = element.getBoundingClientRect();
      return {
        left: rectangle.left,
        top: rectangle.top,
        right: rectangle.right,
        bottom: rectangle.bottom,
        width: rectangle.width,
        height: rectangle.height,
      };
    }
    const header: Bounds = bounds(headerRectangle);
    function intersects(first: Bounds, second: Bounds): boolean {
      return first.left < second.right &&
        first.right > second.left &&
        first.top < second.bottom &&
        first.bottom > second.top;
    }
    const inHeader: Node["textContent"][] = [
      ...document.querySelectorAll("svg text"),
    ]
      .filter((element: Element): boolean => intersects(bounds(element), header))
      .map((element: Element) : string => element.textContent);
    const memberPanelText: string = [...bodyText.querySelectorAll(":scope > tspan")]
      .map(readDiagramRow)
      .join("");
    const targetRectangle: ReturnType<Element["querySelector"]> = target.querySelector("rect");
    if (!targetRectangle)
      window.logAndThrow(new Error("Expected a target class box."));
    return {
      header,
      box: bounds(bodyRectangle),
      headerText: bounds(headerText),
      bodyText: bounds(bodyText),
      headerValue: headerText.textContent,
      memberPanelText,
      inHeader,
      target: bounds(targetRectangle),
    };
}

function readDiagramRow(row: Element): string {
  return [...row.childNodes].map(readDiagramNode).join("");
}

function readDiagramNode(node: ChildNode): string {
  if (node.nodeName.toLowerCase() !== "tspan") return node.textContent ?? "";
  return [...node.childNodes]
    .filter(isTextNode)
    .map(readTextContent)
    .join("");
}

function isTextNode(node: ChildNode): boolean {
  return node.nodeType === Node.TEXT_NODE;
}

function readTextContent(node: ChildNode): string {
  return node.textContent ?? "";
}
