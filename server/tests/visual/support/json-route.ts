import type { Route } from 'playwright';

export function jsonRoute(value: unknown): (route: Route) => Promise<void> {
  return async (route: Route): Promise<void> => fulfillJsonRoute(route, value);
}

async function fulfillJsonRoute(route: Route, value: unknown): Promise<void> {
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(value),
  });
}
