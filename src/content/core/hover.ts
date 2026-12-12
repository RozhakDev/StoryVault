import { LIMITS, TIMINGS } from '@shared/config/constants';
import { isOwnUi } from '../ui/shadow-ui';

export type MediaEl = HTMLImageElement | HTMLVideoElement;

export interface HoveredMedia {
  el: MediaEl;
  rect: DOMRect;
}

type Listener = (h: HoveredMedia | null) => void;

const listeners = new Set<Listener>();
let current: HoveredMedia | null = null;
let pointer: { x: number; y: number } | null = null;
let frame = 0;
let hideTimer: number | undefined;
let started = false;

function isMedia(e: Element): e is MediaEl {
  if (!(e instanceof HTMLImageElement || e instanceof HTMLVideoElement)) return false;
  if (isOwnUi(e)) return false;
  const r = e.getBoundingClientRect();
  return r.width >= LIMITS.minMediaSizePx && r.height >= LIMITS.minMediaSizePx;
}

function emit(next: HoveredMedia | null): void {
  current = next;
  listeners.forEach((l) => {
    try {
      l(next);
    } catch {
    }
  });
}

function visibleRect(el: Element): DOMRect {
  let { left, top, right, bottom } = el.getBoundingClientRect();
  for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
    const cs = getComputedStyle(a);
    const clipX = cs.overflowX !== 'visible';
    const clipY = cs.overflowY !== 'visible';
    if (clipX || clipY) {
      const r = a.getBoundingClientRect();
      if (clipX) {
        left = Math.max(left, r.left);
        right = Math.min(right, r.right);
      }
      if (clipY) {
        top = Math.max(top, r.top);
        bottom = Math.min(bottom, r.bottom);
      }
    }
    if (cs.position === 'fixed') break;
  }
  return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
}

function sameRect(a: DOMRect, b: DOMRect): boolean {
  return Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1;
}

function evaluate(): void {
  frame = 0;
  if (!pointer) return;
  try {
    const stack = document.elementsFromPoint(pointer.x, pointer.y);
    const media = stack.find(isMedia);
    const onOwnUi = stack.length > 0 && isOwnUi(stack[0]);

    if (media) {
      clearTimeout(hideTimer);
      hideTimer = undefined;
      const rect = visibleRect(media);
      if (media !== current?.el || !sameRect(rect, current.rect)) emit({ el: media, rect });
      return;
    }
    if (onOwnUi && current) {
      clearTimeout(hideTimer);
      hideTimer = undefined;
      return;
    }
    if (current && hideTimer === undefined) {
      hideTimer = window.setTimeout(() => {
        hideTimer = undefined;
        emit(null);
      }, TIMINGS.hoverHideMs);
    }
  } catch {
  }
}

function queue(): void {
  if (!frame) frame = requestAnimationFrame(evaluate);
}

function start(): void {
  started = true;
  document.addEventListener('mousemove', (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    queue();
  }, { passive: true, capture: true });
  addEventListener('scroll', queue, { passive: true, capture: true });
  addEventListener('resize', queue, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => {
    pointer = null;
    emit(null);
  });
}

export function onHover(sub: Listener): () => void {
  if (!started) start();
  listeners.add(sub);
  return () => listeners.delete(sub);
}
