import type { OptionalBrowserBoundsT } from '../../support/browser-bounds.js';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { test } from 'node:test';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { REGULAR_SEQUENCE_GEOMETRY_FLOW, withSequenceDiagram } from '../../semantic-sequence-diagram.js';

interface MessageBounds {
  readonly arrowY: number;
  readonly labelBottom: number;
  readonly kind: string;
}


export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'bottom-aligns sequence message text just above its arrow',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [{ when: '2026/12/03 13:35', text: 'In sequence diagrams, align each message label at the bottom of the text block just above its arrow, leaving almost no gap between text and line.' }],
  },
};

const MAXIMUM_LABEL_ARROW_GAP: number = 3;

async function inspectLabelBottomAlignment(diagram: Locator): Promise<void> {
  const messages: Locator[] = await diagram.locator('.sequence-message').all();
  assert.ok(messages.length > 0, 'the diagram contains message arrows');
  for (const message of messages) {
    const arrowBounds: OptionalBrowserBoundsT = await message.locator('.sequence-message-arrow').boundingBox();
    const labelBounds: OptionalBrowserBoundsT = await message.locator('.sequence-message-label').boundingBox();
    assert.ok(arrowBounds && labelBounds, 'each message has measurable arrow and label bounds');
    const gap: number = arrowBounds.y - (labelBounds.y + labelBounds.height);
    const labelIsAlmostTouchingArrow: boolean = gap >= 0 && gap <= MAXIMUM_LABEL_ARROW_GAP;
    const messageKind: string = await message.getAttribute('data-kind') ?? 'unknown';
    const labelGapFailureMessage: string = `${messageKind} label gap is ${String(gap)}px; expected 0-${String(MAXIMUM_LABEL_ARROW_GAP)}px`;
    assert.ok(labelIsAlmostTouchingArrow, labelGapFailureMessage);
  }
}

export function registerSequenceLabelBottomAlignmentCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await withSequenceDiagram(REGULAR_SEQUENCE_GEOMETRY_FLOW, inspectLabelBottomAlignment);
  });
}
