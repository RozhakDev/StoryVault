import { TIMINGS } from '@shared/config/constants';
import { isExtensionContextValid } from '@shared/contracts/messages';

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
let pollTimer: number | undefined;

function check(): void {
  if (!isExtensionContextValid()) {
    if (pollTimer !== undefined) {
      clearInterval(pollTimer);
      pollTimer = undefined;
    }
    return;
  }
  if (location.href === lastHref) return;
  lastHref = location.href;
  const r = currentRoute();
  listeners.forEach((l) => {
    try {
      l(r);
    } catch {
    }
  });
}

let started = false;
export function onRouteChange(l: Listener): () => void {
  listeners.add(l);
  if (!started) {
    started = true;
    lastHref = location.href;
    pollTimer = window.setInterval(check, TIMINGS.routePollMs);
    addEventListener('popstate', check);
  }
  return () => listeners.delete(l);
}
