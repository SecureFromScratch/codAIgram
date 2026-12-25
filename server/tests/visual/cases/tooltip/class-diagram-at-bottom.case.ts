import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import { test } from "node:test";
import { page, setVisualClasses } from '../../test-support.js';
import { checkTooltipAtPanelEdge } from "../../support/tooltip-support.js";
import { onlyForTests } from '@codaigram/shared/class-types';


function createTooltipSupportingClass(_value: unknown, index: number): ClassDetailsT {
  return onlyForTests.vv_ClassDetails.parse({
    name: `ABox${String(index + 1).padStart(2, '0')}`,
    component: '',
    methods: [{
      name: 'describe',
      overloads: [{ args: [{ arg: '+RET', t: 'string' }] }],
    }],
    relations: [],
  });
}
export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: "fits the method tooltip when ClassDiagram is scrolled to the bottom",
  testType: 'playwright',
  prompt: {
    availability: "available",
  
    history: [
      { when: "2026/11/15 09:35", text: "add 2 visual tests - when the ClassDiagram clasbox is at the top of the screen and when it's at the lowest position on the screen (using the scrollbar) and the mouse is hovered the tooltip appears and is not truncated by screen or graph-panel limits." },
    ],
  },
};
export function registerClassDiagramAtBottomTooltipCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    const supportingClasses: ClassDetailsT[] = Array.from({ length: 24 }, createTooltipSupportingClass);
    const classDiagram: ClassDetailsT = onlyForTests.vv_ClassDetails.parse({
      name: 'ClassDiagram',
      component: '',
      methods: [
        {
          name: 'addClass',
          overloads: [{
            args: [
              { arg: '+RET', t: 'void' },
              { arg: 'name', t: 'string' },
              { arg: 'publicMethods', t: 'string[]' },
            ],
          }],
        },
      ],
      relations: [],
    });
    await setVisualClasses([...supportingClasses, classDiagram]);
    await page.reload();
    await page.locator('[data-class-name="ClassDiagram"]').waitFor();
    await checkTooltipAtPanelEdge("bottom");
  });
}
