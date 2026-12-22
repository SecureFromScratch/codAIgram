import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import { onlyForTests } from '@codaigram/shared/class-types';


export const SOURCE_CLASS_NAME: string = 'ConnectorPortSource';

export const FIRST_TARGET_NAME: string = 'ConnectorPortTargetOne';

export const SECOND_TARGET_NAME: string = 'ConnectorPortTargetTwo';

export const CONNECTED_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: SOURCE_CLASS_NAME,
    component: '',
    methods: [{ name: 'send', overloads: [{ args: [] }] }],
    relations: [
      { 
        kind: 'REF', 
        name: 'first', 
        target: FIRST_TARGET_NAME, 
        many: false },
      { 
        kind: 'REF', 
        name: 'second', 
        target: SECOND_TARGET_NAME, 
        many: false },
    ],
  },
  {
    name: FIRST_TARGET_NAME,
    component: '',
    methods: [{ name: 'receiveFirst', overloads: [{ args: [] }] }],
    relations: [],
  },
  {
    name: SECOND_TARGET_NAME,
    component: '',
    methods: [{ name: 'receiveSecond', overloads: [{ args: [] }] }],
    relations: [],
  },
]);

export interface ConnectorStartPoint {
  readonly x: number;
  readonly y: number;
}

export interface ConnectorSamplePoint {
  readonly x: number;
  readonly y: number;
}

export function readConnectorStartPoints(elements: Element[]): ConnectorStartPoint[] {
  const starts: ConnectorStartPoint[] = [];
  for (const element of elements) {
    const path: string = element.getAttribute('d') ?? '';
    // UNTRUST-ALLOW-NULLISH: SVG path data may be absent when a connector has not rendered; preserve that state so the parser skips it rather than fabricating an origin point.
    const start: RegExpMatchArray | null = path.match(/^M\s*([-+\d.]+)[, ]+\s*([-+\d.]+)/u);
    if (!start) continue;
    starts.push({ x: Number(start[1]), y: Number(start[2]) });
  }
  return starts;
}

export function readConnectorInteriorSamples(elements: Element[]): ConnectorSamplePoint[][] {
  const allSamples: ConnectorSamplePoint[][] = [];
  for (const element of elements) {
    const path: SVGPathElement = element as SVGPathElement;
    // UNTRUST-ALLOW-NULLISH: SVG getScreenCTM returns null for detached paths, which cannot be sampled in screen coordinates; record no samples for those paths.
    const transform: DOMMatrix | null = path.getScreenCTM();
    if (!transform) {
      allSamples.push([]);
      continue;
    }
    const length: number = path.getTotalLength();
    const samples: ConnectorSamplePoint[] = [];
    for (let distance: number = 8; distance <= length - 8; distance += 4) {
      const point: DOMPoint = path.getPointAtLength(distance).matrixTransform(transform);
      samples.push({ x: point.x, y: point.y });
    }
    allSamples.push(samples);
  }
  return allSamples;
}

export function maximumSharedPathSamples(paths: readonly ConnectorSamplePoint[][]): number {
  let maximumSharedSamples: number = 0;
  for (let firstIndex: number = 0; firstIndex < paths.length; firstIndex += 1) {
    for (let secondIndex: number = firstIndex + 1; secondIndex < paths.length; secondIndex += 1) {
      const firstPath: readonly ConnectorSamplePoint[] = paths[firstIndex] ?? [];
      const secondPath: readonly ConnectorSamplePoint[] = paths[secondIndex] ?? [];
      let sharedSamples: number = 0;
      for (const firstPoint of firstPath) {
        const sharesPathPoint: boolean = secondPath.some((secondPoint: ConnectorSamplePoint) : boolean => Math.hypot(firstPoint.x - secondPoint.x, firstPoint.y - secondPoint.y) <= 1.5);
        if (sharesPathPoint) sharedSamples += 1;
      }
      maximumSharedSamples = Math.max(maximumSharedSamples, sharedSamples);
    }
  }
  return maximumSharedSamples;
}
