export interface BrowserBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

// UNTRUST-ALLOW-NULLISH: Playwright returns null for elements without a visible box; visual assertions need to distinguish that state from an actual box with zero dimensions.
export type OptionalBrowserBoundsT = BrowserBounds | null;
