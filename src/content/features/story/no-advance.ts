import { STORY_CONTROL_LABELS } from '@shared/config/instagram';
import { isExtensionContextValid } from '@shared/contracts/messages';
import { currentRoute, onRouteChange, type Route } from '../../core/router';
import type { StoryFeature } from './toolbar';

const STOP_BEFORE_MS = 250;
const STOP_AT = 0.985;
const SAMPLE_MS = 100;
const RETRY_MS = 150;

const isStoryRoute = (r: Route) => r.kind === 'stories' || r.kind === 'highlight';

type ToggleState = 'playing' | 'paused';

function findToggle(): { btn: HTMLElement; state: ToggleState } | null {
  for (const svg of document.querySelectorAll('svg[aria-label]')) {
    const label = svg.getAttribute('aria-label') ?? '';
    const state: ToggleState | null = STORY_CONTROL_LABELS.pause.includes(label)
      ? 'playing'
      : STORY_CONTROL_LABELS.play.includes(label)
        ? 'paused'
        : null;
    if (!state) continue;
    const btn = svg.closest<HTMLElement>('[role="button"], button');
    if (btn && btn.getBoundingClientRect().width > 0) return { btn, state };
  }
  return null;
}

function findFill(near: Element): HTMLElement | null {
  for (let a = near.parentElement; a && a !== document.body; a = a.parentElement) {
    for (const fill of a.querySelectorAll<HTMLElement>('div[style*="translateX"]')) {
      const bar = fill.parentElement;
      if (!bar) continue;
      const r = bar.getBoundingClientRect();
      if (r.height > 0 && r.height <= 6 && getComputedStyle(bar).overflow === 'hidden') return fill;
    }
  }
  return null;
}

function progressOf(fill: HTMLElement): number | null {
  try {
    const w = fill.getBoundingClientRect().width;
    if (!w) return null;
    const t = getComputedStyle(fill).transform;
    const tx = !t || t === 'none' ? 0 : new DOMMatrixReadOnly(t).m41;
    if (!Number.isFinite(tx)) return null;
    return Math.min(1, Math.max(0, 1 + tx / w));
  } catch {
    return null;
  }
}

export const storyNoAdvance: StoryFeature = {
  id: 'story-no-advance',
  isEnabled: (s) => s['stories.noAutoAdvance'],
  start() {
    let frame = 0;
    let anchor: { fill: HTMLElement; p: number; t: number } | null = null;
    let rate = 0;
    let held: { fill: HTMLElement; href: string; confirmed: boolean; released: boolean; clickedAt: number } | null = null;

    const tick = () => {
      if (!isExtensionContextValid()) {
        frame = 0;
        return;
      }
      frame = requestAnimationFrame(tick);
      try {
        const toggle = findToggle();
        const fill = toggle && findFill(toggle.btn);
        const p = fill && progressOf(fill);
        if (!toggle || !fill || p == null) return;
        const now = performance.now();

        if (held && (held.fill !== fill || held.href !== location.href || p < 0.5)) {
          if (held.confirmed && !held.released && toggle.state === 'paused') toggle.btn.click();
          held = null;
          anchor = null;
          rate = 0;
          return;
        }
        if (held) {
          if (toggle.state === 'paused') held.confirmed = true;
          else if (held.confirmed) held.released = true;
          else if (now - held.clickedAt > RETRY_MS) {
            toggle.btn.click();
            held.clickedAt = now;
          }
          return;
        }

        if (!anchor || anchor.fill !== fill || p < anchor.p) {
          anchor = { fill, p, t: now };
          rate = 0;
        } else if (now - anchor.t >= SAMPLE_MS) {
          if (p > anchor.p) rate = (p - anchor.p) / (now - anchor.t);
          anchor = { fill, p, t: now };
        }

        if (toggle.state !== 'playing') return;
        const msLeft = rate > 0 ? (1 - p) / rate : Infinity;
        if (msLeft <= STOP_BEFORE_MS || p >= STOP_AT) {
          toggle.btn.click();
          held = { fill, href: location.href, confirmed: false, released: false, clickedAt: now };
        }
      } catch {
      }
    };

    const sync = (r: Route) => {
      if (isStoryRoute(r) && !frame) frame = requestAnimationFrame(tick);
      else if (!isStoryRoute(r) && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        anchor = null;
        held = null;
      }
    };
    sync(currentRoute());
    const off = onRouteChange(sync);
    return () => {
      off();
      cancelAnimationFrame(frame);
    };
  },
};
