export interface EditorDecorationStyle {
  readonly line: string;
  readonly style: string;
  readonly color: string;
}

export interface MissingClassNameDecoration extends EditorDecorationStyle {
  readonly content: string;
}

export interface EditorLineMetrics {
  readonly width: number;
  readonly height: number;
  readonly whiteSpace: string;
  readonly viewport: number;
}

export interface HeaderTokenStyle {
  readonly weight: string;
  readonly style: string;
  readonly decoration: string;
}

export interface OwnershipTokenStyle extends HeaderTokenStyle {
  readonly color: string;
}

export interface OwnershipConnectorVisual {
  readonly headerHeight: number;
  readonly partialHeight: number;
  readonly headerFill: string;
  readonly partialFill: string;
  readonly marker: string;
  readonly labels: readonly string[];
}

export interface ActualCodeLayout {
  readonly clientHeight: number;
  readonly lineHeight: number;
  readonly renderedLineCount: number;
}

export interface ActualCodeScrollMetrics {
  readonly clientHeight: number;
  readonly scrollHeight: number;
  readonly scrollTop: number;
}

export interface ActualCodeScrollbarMetrics {
  readonly overflowY: string;
  readonly scrollHeight: number;
  readonly clientHeight: number;
}

export interface ActualCodeEdgeBounds {
  readonly top: number;
  readonly bottom: number;
  readonly viewportHeight: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
}

export interface ActualCodeTooltipBounds extends ActualCodeEdgeBounds {
  readonly panelTop: number;
  readonly panelBottom: number;
  readonly text: string;
}

export interface MethodTooltipStyle {
  readonly weight: string;
  readonly parentheses: string;
  readonly names: readonly string[];
  readonly details: readonly string[];
  readonly text: string;
}

export interface ScrollContainerMetrics {
  readonly clientWidth: number;
  readonly scrollWidth: number;
  readonly clientHeight: number;
  readonly scrollHeight: number;
}

export interface TooltipSourceLayout {
  readonly top: number;
  readonly bottom: number;
  readonly viewportHeight: number;
  readonly panelTop: number;
  readonly panelBottom: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
  readonly text: string;
}

export interface TooltipViewportBounds {
  readonly tip: DOMRect;
  readonly panel: DOMRect;
  readonly width: number;
  readonly height: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
  readonly text: string;
}
