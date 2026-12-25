import assert from 'node:assert/strict';
import type { Response } from 'playwright';
import { test } from 'node:test';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


const CLASS_PROJECTION_NAME: string = 'ClassProjection';
const CLASS_WORKSPACE_MODEL_NAME: string = 'ClassWorkspaceModel';
const CLICK_TIMER_NAME: string = 'clickTimer';
const CLASS_DETAILS: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: CLASS_PROJECTION_NAME,
    component: '',
    methods: [
      {
        name: 'classDetailsToText',
        overloads: [
          {
            args: [{ arg: '+RET', t: 'string' }, { arg: 'details', t: 'ClassDetails' }]
          },
        ],
      },
        {
          name: 'classDetailsToDiagram',
          overloads: [
            {
              args: [{ arg: '+RET', t: 'Diagram' }, { arg: 'details', t: 'ClassDetails' }]
            },
          ],
        },
        {
          name: 'classDetailsToDiagramSet',
          overloads: [
            {
              args: [{ arg: '+RET', t: 'Diagram' }, { arg: 'details', t: 'ClassDetails[]' }]
            },
          ],
        },
        {
          name: 'module',
          overloads: [{ args: [{ arg: '+RO', t: 'ClassProjectionModule' }] }],
        },
        {
          name: 'details',
          overloads: [{ args: [{ arg: '+RO', t: 'ClassDetails' }] }],
        },
    ],
    relations: [],
  },
  {
    name: CLASS_WORKSPACE_MODEL_NAME,
    component: '',
    methods: [
      {
        name: 'current',
        overloads: [
          {
            args: [{ arg: '+RO', t: 'ReadonlyMap<string, ClassDetails>' }]
          },
        ],
      },
      {
        name: 'changes',
        overloads: [
          {
            args: [{ arg: '+RO', t: 'ReadonlyMap<string, ClassChange[]>' }]
          },
        ],
      },
      {
        name: 'getClassNames',
        overloads: [{ args: [{ arg: '+RET', t: 'string[]' }] }],
      },
      {
        name: 'getClassChain',
        overloads: [
          {
            args: [{ arg: '+RET', t: 'ClassDetails[]' }, { arg: 'rootName', t: 'string' }]
          },
        ],
      },
      {
        name: 'tryGetModel',
        overloads: [
          {
            args: [{ arg: '+RET', t: 'Result<ClassDetails, Error>' }, { arg: 'className', t: 'string' }]
          },
        ],
      },
    ],
    relations: [],
  },
  {
    name: CLICK_TIMER_NAME,
    component: '',
    methods: [
      {
        name: 'scheduleClick',
        overloads: [
          {
            args: [{ arg: '+RET', t: 'number' }, { arg: 'callback', t: '() => void' }]
          },
        ],
      },
      {
        name: 'scheduleTimeout',
        overloads: [
          {
            args: [{ arg: '+RET', t: 'number' }, { arg: 'callback', t: '() => void' }]
          },
        ],
      },
      {
        name: 'timer',
        overloads: [{ args: [{ arg: '+RW', t: '() => void' }] }],
      },
    ],
    relations: [],
  },
]);

interface ClassboxTextStart {
  readonly className: string;
  readonly text: string;
  readonly offsetFromBox: number;
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'aligns classbox member text to one shared text column',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/08 00:00', text: 'Add a visual test that the first non-whitespace, non-marker text character on every classbox member line begins at one shared horizontal offset from its classbox border, even when members have different types and marker emojis.', },
    ],
  },
};

export function registerClassboxTextColumnCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(CLASS_DETAILS);
    const classesRequest: Promise<Response> = page.waitForResponse((response: Response) =>
      new URL(response.url()).pathname.endsWith('/getClasses') && response.status() === 200);
    await page.reload();
    await classesRequest;

    const classboxTextStarts: ClassboxTextStart[] = await page.evaluate(readClassboxTextStarts);
    for (const className of [CLASS_PROJECTION_NAME, CLASS_WORKSPACE_MODEL_NAME, CLICK_TIMER_NAME]) {
      const classStarts: ClassboxTextStart[] = classboxTextStarts.filter((item: ClassboxTextStart): boolean => item.className === className);
      const hasSeveralMemberLines: boolean = classStarts.length > 1;
      const memberLinesDetails: string = JSON.stringify(classStarts);
      const memberLinesFailureMessage: string = `${className} should render several member lines: ${memberLinesDetails}.`;
      assert.ok(hasSeveralMemberLines, memberLinesFailureMessage);
      const firstTextOffset: number = classStarts[0]?.offsetFromBox ?? Number.NaN;
      const offsets: number[] = classStarts.map((item: ClassboxTextStart): number => item.offsetFromBox);
      const allLinesShareOneTextColumn: boolean = offsets.every((offset: number): boolean => Math.abs(offset - firstTextOffset) <= 0.5);
      const offsetDetails: string = offsets.join(', ');
      const sharedColumnFailureMessage: string = `${className} member text should share one left edge; offsets=${offsetDetails}; lines=${memberLinesDetails}.`;
      assert.ok(allLinesShareOneTextColumn, sharedColumnFailureMessage);
    }
  });
}

function readClassboxTextStarts(): ClassboxTextStart[] {
  const classBoxes: Element[] = Array.from(document.querySelectorAll('.canvas [data-class-name]'));
  const result: ClassboxTextStart[] = [];
  for (const classBox of classBoxes) {
    // UNTRUST-ALLOW-NULLISH: Missing class-name attributes indicate a malformed rendered box, so preserve the DOM's null result and use an empty display value that will fail the expected class-name comparison.
    const className: string = classBox.getAttribute('data-class-name') ?? '';
    // UNTRUST-ALLOW-NULLISH: querySelector returns null when the expected SVG text or border is missing; retaining that state lets the fixture skip incomplete classboxes rather than invent geometry.
    const body: SVGTextContentElement | null = classBox.querySelector('text[joint-selector="bodyText"]');
    // UNTRUST-ALLOW-NULLISH: querySelector returns null when the expected classbox border has not rendered; retaining that state lets the fixture skip incomplete classboxes rather than invent geometry.
    const border: Element | null = classBox.querySelector('rect[joint-selector="body"]');
    if (!body || !border) continue;
    // UNTRUST-ALLOW-NULLISH: SVG getScreenCTM returns null when a node is detached or has no screen transform; such a node cannot provide a meaningful screen-space text offset.
    const bodyTransform: DOMMatrix | null = body.getScreenCTM();
    if (!bodyTransform) continue;
    const borderLeft: number = border.getBoundingClientRect().left;
    const rows: SVGTextContentElement[] = Array.from(body.querySelectorAll(':scope > tspan.v-line')) as SVGTextContentElement[];
    for (const row of rows) {
      const text: string = row.textContent ?? '';
      // UNTRUST-ALLOW-NULLISH: String.match returns null only when the leading marker pattern is absent; that means the line starts with ordinary text and has zero marker characters to skip.
      const markerMatch: RegExpMatchArray | null = text.match(/^(?:\u{270F}\u{FE0F}|\u{26A1})*/u);
      let firstTextIndex: number = markerMatch?.[0].length ?? 0;
      while (firstTextIndex < text.length && /\s/u.test(text.charAt(firstTextIndex))) firstTextIndex += 1;
      if (firstTextIndex >= text.length) continue;
      const textPosition: DOMPoint = row.getStartPositionOfChar(firstTextIndex);
      const screenPosition: DOMPoint = new DOMPoint(textPosition.x, textPosition.y).matrixTransform(bodyTransform);
    result.push({
      className,
      text,
      offsetFromBox: screenPosition.x - borderLeft,
    });
    }
  }
  return result;
}
