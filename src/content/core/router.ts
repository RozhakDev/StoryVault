import { TIMINGS } from '@shared/config/constants';

export type RouteKind = 'stories' | 'highlight' | 'other';

export interface Route {
  kind: RouteKind;
  username?: string;
  storyId?: string;
  highlightId?: string;
}

export function parseRoute(pathname: string): Route {
  const parts = pathname.split('/').filter(Boolean);
  const [a, b, c] = parts;
  if (a === 'stories') {
    if (b === 'highlights' && c) return { kind: 'highlight', highlightId: c };
    if (b) return { kind: 'stories', username: b, storyId: c };
  }
  return { kind: 'other' };
}

export function currentRoute(): Route {
  return parseRoute(location.pathname);
}

type Listener = (r: Route) => void;
const listeners = new Set<Listener>();
let lastHref = '';

function check(): void {
  if (location.href === lastHref) return;
  lastHref = location.href;
  const r = currentRoute();
  listeners.forEach((l) => l(r));
}

let started = false;
export function onRouteChange(l: Listener): () => void {
  listeners.add(l);
  if (!started) {
    started = true;
    lastHref = location.href;
    setInterval(check, TIMINGS.routePollMs);
    addEventListener('popstate', check);
  }
  return () => listeners.delete(l);
}
