import type { OptionalBrowserBoundsT } from '../../support/browser-bounds.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { REGULAR_SEQUENCE_GEOMETRY_FLOW, withSequenceDiagram } from '../../semantic-sequence-diagram.js';

interface ArrowLabelBounds {
  readonly arrowY: number;
  readonly labelHeight: number;
}


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'uses only the vertical spacing needed to fit labels between sequence arrows',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/03 13:35', text: 'In sequence diagrams, set the vertical distance between consecutive arrows to the minimum needed for the next message label to fit without overlapping the previous arrow line.' }],
  },
};

const MINIMUM_TOTAL_CLEARANCE: number = 4;
const MAXIMUM_TOTAL_CLEARANCE: number = 8;

async function inspectMinimumArrowSpacing(diagram: Locator): Promise<void> {
  const messages: Locator[] = await diagram.locator('.sequence-message').all();
  assert.ok(messages.length > 1, 'the diagram contains consecutive message arrows');
  const bounds: ArrowLabelBounds[] = [];
  for (const message of messages) {
    const arrowBounds: OptionalBrowserBoundsT = await message.locator('.sequence-message-arrow').boundingBox();
    const labelBounds: OptionalBrowserBoundsT = await message.locator('.sequence-message-label').boundingBox();
    assert.ok(arrowBounds && labelBounds, 'each message has measurable arrow and label bounds');
    bounds.push({ arrowY: arrowBounds.y, labelHeight: labelBounds.height });
  }
  for (let index: number = 1; index < bounds.length; index += 1) {
    const previousArrow: ArrowLabelBounds = bounds[index - 1]!;
    const currentMessage: ArrowLabelBounds = bounds[index]!;
    const arrowDistance: number = currentMessage.arrowY - previousArrow.arrowY;
    const clearanceBeyondLabel: number = arrowDistance - currentMessage.labelHeight;
    const spacingIsMinimal: boolean = clearanceBeyondLabel >= MINIMUM_TOTAL_CLEARANCE
      && clearanceBeyondLabel <= MAXIMUM_TOTAL_CLEARANCE;
    const spacingFailureMessage: string = `arrows ${String(index - 1)} and ${String(index)} are ${String(arrowDistance)}px apart around a ${String(currentMessage.labelHeight)}px label; expected only ${String(MINIMUM_TOTAL_CLEARANCE)}-${String(MAXIMUM_TOTAL_CLEARANCE)}px of clearance`;
    assert.ok(
      spacingIsMinimal,
      spacingFailureMessage,
    );
  }
}

export function registerSequenceArrowSpacingCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await withSequenceDiagram(REGULAR_SEQUENCE_GEOMETRY_FLOW, inspectMinimumArrowSpacing);
  });
}
