import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Controller, Snapshot } from '../controller';

export function useSnapshot(controller: Controller): Snapshot {
  const [, setVersion] = useState(0);
  useLayoutEffect(() => controller.subscribe(() => setVersion((v) => v + 1)), [controller]);
  return controller.getSnapshot();
}

/**
 * Today's date, redrawing the caller if it changes while the page is left open.
 * It is checked every few seconds rather than timed for midnight, because timers
 * stall while a device sleeps and the clock itself can be changed.
 */
export function useToday(controller: Controller): string {
  const today = controller.today();
  const [, setVersion] = useState(0);
  useEffect(() => {
    const check = () => {
      if (controller.today() !== today) setVersion((v) => v + 1);
    };
    const timer = setInterval(check, 10_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [controller, today]);
  return today;
}

export const ROUTES = ['points', 'day', 'week', 'setup', 'display'] as const;
export type Route = (typeof ROUTES)[number];

function routeFromHash(): Route {
  const name = window.location.hash.replace(/^#\/?/, '');
  return ROUTES.find((route) => route === name) ?? 'points';
}

export function useRoute(): Route {
  const [route, setRoute] = useState(routeFromHash);
  useEffect(() => {
    const update = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}

/**
 * If an update removes the control that had focus, the browser drops focus to
 * the top of the document. Move it to the page heading instead, so keyboard and
 * screen reader users keep their place.
 */
export function useFocusRescue(): void {
  const last = useRef<Element | null>(null);
  useEffect(() => {
    const remember = (event: FocusEvent) => (last.current = event.target as Element);
    document.addEventListener('focusin', remember);
    return () => document.removeEventListener('focusin', remember);
  }, []);
  useLayoutEffect(() => {
    const lost = last.current && !last.current.isConnected;
    if (lost && (!document.activeElement || document.activeElement === document.body)) {
      document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    }
  });
}
