import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync(new URL('../src/sw/sw.js', import.meta.url), 'utf8')
  .replace("'__VERSION__'", '"new"')
  .replace('__FILES__', '["./", "./app.js"]');

/** Run the worker against stand-ins for the browser objects it uses. */
function load(cacheNames: string[] = []) {
  const handlers: Record<string, (event: any) => void> = {};
  const cache = { match: vi.fn(async () => 'from cache'), addAll: vi.fn() };
  const caches = {
    open: vi.fn(async () => cache),
    keys: async () => cacheNames,
    delete: vi.fn(async () => true),
  };
  const self = {
    location: { origin: 'https://example.test' },
    clients: { claim: vi.fn() },
    addEventListener: (type: string, handler: (event: any) => void) => (handlers[type] = handler),
  };
  new Function('self', 'caches', 'fetch', source)(self, caches, vi.fn());
  const fire = async (type: string, request?: object) => {
    let outcome: Promise<unknown> | undefined;
    const keep = (promise: Promise<unknown>) => (outcome = promise);
    handlers[type]!({ request, waitUntil: keep, respondWith: keep });
    return outcome;
  };
  return { fire, cache, caches };
}

const get = (url: string, mode = 'cors') => ({ method: 'GET', url, mode });

describe('service worker', () => {
  it('serves cached files even when the server sends Vary headers', async () => {
    const { fire, cache } = load();
    const request = get('https://example.test/app.js');
    expect(await fire('fetch', request)).toBe('from cache');
    expect(cache.match).toHaveBeenCalledWith(request, { ignoreSearch: true, ignoreVary: true });
  });

  it('serves the app page for any navigation', async () => {
    const { fire, cache } = load();
    await fire('fetch', get('https://example.test/index.html?x=1', 'navigate'));
    expect(cache.match).toHaveBeenCalledWith('./', expect.anything());
  });

  it('leaves other origins and non-GET requests alone', async () => {
    const { fire } = load();
    expect(await fire('fetch', get('https://elsewhere.test/a.js'))).toBeUndefined();
    expect(
      await fire('fetch', { ...get('https://example.test/a'), method: 'POST' }),
    ).toBeUndefined();
  });

  it('removes only its own old caches', async () => {
    const { fire, caches } = load([
      'classroom-points-old',
      'classroom-points-new',
      'another-site-v1',
    ]);
    await fire('activate');
    expect(caches.delete.mock.calls).toEqual([['classroom-points-old']]);
  });
});
