import assert from 'node:assert/strict';
import type { Locator, Response } from 'playwright';
import { test } from 'node:test';
import { FileName } from '@codaigram/shared/file-and-path';
import type { ClassDetailsT } from '../../../../dist/memory-repository.js';
import type { TestCaseMetadata } from '../../../test-case-metadata.js';
import { page, setVisualClasses } from '../../test-support.js';
import { onlyForTests } from '@codaigram/shared/class-types';


// TEMPORARY COMPONENT FILTER FEATURE: This test can be removed when the temporary component selector is retired.
const COMPONENT_FILTER_CLASSES: readonly ClassDetailsT[] = onlyForTests.vv_ClassDetailsList.parse([
  {
    name: 'AFeatureRoot',
    component: new FileName('feature-alpha'),
    methods: [],
    relations: [{
      kind: 'REF',
      name: 'external',
      target: 'BUnrelatedOne',
      many: false,
    }],
  },
  {
    name: 'BUnrelatedOne',
    component: new FileName('feature-beta'),
    methods: [],
    relations: [],
  },
  {
    name: 'CUnrelatedTwo',
    component: new FileName('feature-beta'),
    methods: [],
    relations: [],
  },
  {
    name: 'ZFeatureDetail',
    component: new FileName('feature-alpha'),
    methods: [],
    relations: [],
  },
  {
    name: 'TopLevelClass',
    component: '',
    methods: [],
    relations: [],
  },
]);

interface ComponentFilteredResponse {
  readonly classes: readonly { readonly name: string }[];
}

export const TEST_CASE_METADATA: TestCaseMetadata = {
  title: 'filters the graph by component and recalculates its layout',
  testType: 'playwright',
  prompt: {
    availability: 'available',
    history: [
      { when: '2026/12/07 00:00', text: 'Add a temporary component combobox beside the project selector. It lists component names plus the empty and wildcard values, and selecting a component redraws and re-layouts only its classes.' },
    ],
  },
};

export function registerComponentFilterCase(): void {
  test(TEST_CASE_METADATA.title, async () => {
    await setVisualClasses(COMPONENT_FILTER_CLASSES);
    const componentsRequest: Promise<Response> = page.waitForResponse((response: Response): boolean => new URL(response.url()).pathname.endsWith('/getComponents') && response.status() === 200);
    await page.reload();
    await componentsRequest;

    const componentSelector: Locator = page.getByRole('combobox', { name: 'Current component' });
    await componentSelector.locator('option[value="feature-alpha"]').waitFor({ state: 'attached' });
    const optionValues: string[] = await componentSelector.locator('option').evaluateAll((options: HTMLOptionElement[]): string[] => options.map((option: HTMLOptionElement): string => option.value));
    assert.deepEqual(optionValues, ['*', '', 'feature-alpha', 'feature-beta']);

    const allClassBoxes: Locator = page.locator('.canvas [data-class-name]');
    await page.locator('.canvas [data-class-name="ZFeatureDetail"]').waitFor({ state: 'visible' });
    const initialDetailBounds: Awaited<ReturnType<Locator['boundingBox']>> = await page.locator('.canvas [data-class-name="ZFeatureDetail"]').boundingBox();
    assert.ok(initialDetailBounds);

    const filteredRequest: Promise<Response> = page.waitForResponse((response: Response) => {
      const url: URL = new URL(response.url());
      return url.pathname.endsWith('/getClasses') && url.searchParams.get('component') === 'feature-alpha' && response.status() === 200;
    });
    await componentSelector.selectOption('feature-alpha');
    const filteredResponse: Response = await filteredRequest;
    const filteredResponseJson: ComponentFilteredResponse = await filteredResponse.json() as ComponentFilteredResponse;
    const filteredResponseClassNames: string[] = filteredResponseJson.classes.map((item: ComponentFilteredResponse['classes'][number]): string => item.name);
    assert.deepEqual(filteredResponseClassNames, ['AFeatureRoot', 'ZFeatureDetail']);
    await page.locator('.canvas [data-class-name="BUnrelatedOne"]').waitFor({ state: 'detached' });
    await page.locator('.canvas [data-class-name="CUnrelatedTwo"]').waitFor({ state: 'detached' });
    await page.locator('.canvas [data-class-name="TopLevelClass"]').waitFor({ state: 'detached' });
    await page.locator('.canvas [data-class-name="ZFeatureDetail"]').waitFor({ state: 'visible' });

    const filteredClassNames: string[] = await allClassBoxes.evaluateAll((elements: Element[]): string[] => elements.map((element: Element): string => element.getAttribute('data-class-name') ?? ''));
    assert.deepEqual(filteredClassNames.sort(), ['AFeatureRoot', 'ZFeatureDetail']);
    const filteredDetailBounds: Awaited<ReturnType<Locator['boundingBox']>> = await page.locator('.canvas [data-class-name="ZFeatureDetail"]').boundingBox();
    assert.ok(filteredDetailBounds);
    assert.notEqual(filteredDetailBounds.y, initialDetailBounds.y, 'filtering must rebuild and re-layout the remaining graph');

    await componentSelector.selectOption('');
    await page.locator('.canvas [data-class-name="AFeatureRoot"]').waitFor({ state: 'detached' });
    await page.locator('.canvas [data-class-name="TopLevelClass"]').waitFor({ state: 'visible' });
    const topLevelGraphNames: string[] = await allClassBoxes.evaluateAll((elements: Element[]): string[] => elements.map((element: Element): string => element.getAttribute('data-class-name') ?? ''));
    assert.deepEqual(topLevelGraphNames, ['TopLevelClass']);
  });
}
