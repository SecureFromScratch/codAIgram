import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import assert from "node:assert/strict";
import { test } from "node:test";
import { page } from "../../test-support.js";
import type { OwnershipConnectorVisual } from "../../support/visual-test-types.js";

function extractedServerTestCallback015(): OwnershipConnectorVisual {
      const header: ReturnType<Document["querySelector"]> = document.querySelector(
        '[data-class-name="ClassDiagram"] rect[joint-selector="header"]',
      );
      const partial: ReturnType<Document["querySelector"]> = document.querySelector(
        '[data-class-name="Class"] rect',
      );
      const link: ReturnType<Document["querySelector"]> = document.querySelector(
        '.joint-link path[joint-selector="line"]',
      );
      if (!header || !partial || !link)
        window.logAndThrow(new Error("Expected class boxes and ownership link."));
      const markerId: string | undefined = link
        .getAttribute("marker-start")
        ?.match(/#([^\)]+)/)?.[1];
      const markerMarkup: string = markerId ? document.getElementById(markerId)?.innerHTML ?? "" : "";
      return {
        headerHeight: header.getBoundingClientRect().height,
        partialHeight: partial.getBoundingClientRect().height,
        headerFill: header.getAttribute("fill") ?? "",
        partialFill: partial.getAttribute("fill") ?? "",
        marker: markerMarkup,
        labels: [...document.querySelectorAll(".joint-link text")].map(
          (text) : string => text.textContent ?? "",
        ),
      };
    }


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "renders ownership with matching headers and a filled diamond",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "graph visual changes:\n1) classbox top bar (with the name) has to much bottom padding - should be a tighter bar vertically.\n2) the partial class \"Class\" classbox only contains its name - which is the right way, but the bg color/styl should be as for the name bar in a regular (with methods) classbox - it's a classbox with no methods textbox area.\n3) for each method line in the classbox method area - only put the method name. tooltip (when hovering) will contain show full method signature, but with param names and not types. instead types will be listed below, i.e.:\n  addClass(name, publicMethods)\n  -name: string\n  -publicMethods: string[]\n4) the OWNS line should not be listed in thevisual\n5) the name of the member variable for the OWNS classes: Class[] should be on the connector to Class\n6) since this is a OWNS relatiobnship the connector needs to start with a filled diamond (uml standard notation for ownership)" },
    ],
  },
};
export function registerOwnershipConnectorCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const data: OwnershipConnectorVisual = await page.evaluate(extractedServerTestCallback015);
    assert.equal(data.headerHeight, 30);
    assert.equal(data.partialHeight, data.headerHeight);
    assert.equal(data.partialFill, data.headerFill);
        const assertionValue1: unknown = /M 0 0 L 10 -6 L 20 0 L 10 6 Z/;
assert.match(data.marker, assertionValue1);
        const assertionValue2: unknown = /fill="#233f73"/;
assert.match(data.marker, assertionValue2);
        const assertionValue3: unknown = ["classes", "*"];
assert.deepEqual(data.labels, assertionValue3);
  });
}
