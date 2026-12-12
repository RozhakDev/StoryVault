import { LIMITS } from '@shared/config/constants';
import { IG_ALLOWED_MEDIA_HOSTS } from '@shared/config/instagram';
import type { StoryEntry, StoryMediaItem } from '@shared/contracts/types';
import type { MediaEl } from '../../core/hover';
import { currentRoute } from '../../core/router';
import { isOwnUi } from '../../ui/shadow-ui';
import { getReelItems, getUserId } from './api';
import { cdnFileKey, extFromUrl } from './media';

export interface StoryContext {
  el: MediaEl;
  reelId: (offline?: boolean) => Promise<string>;
  username?: string;
  storyId?: string;
}

export interface StoryTarget {
  story: StoryEntry;
  tray: StoryEntry[];
}

function isStoryPreview(el: MediaEl): boolean {
  const r = el.getBoundingClientRect();
  const mid = innerWidth / 2;
  return r.right < mid || r.left > mid;
}

function isAllowedCdnUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && IG_ALLOWED_MEDIA_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

function domImageFallback(ctx: StoryContext): StoryTarget | null {
  if (!(ctx.el instanceof HTMLImageElement)) return null;
  const url = ctx.el.currentSrc || ctx.el.src;
  if (!url || !isAllowedCdnUrl(url)) return null;
  const id = ctx.storyId || String(Math.floor(Date.now() / 1000));
  const item: StoryMediaItem = {
    url,
    type: 'image',
    width: ctx.el.naturalWidth || 0,
    height: ctx.el.naturalHeight || 0,
    ext: extFromUrl(url, 'jpg'),
    id,
  };
  const story: StoryEntry = {
    id,
    username: ctx.username || 'instagram',
    takenAt: Math.floor(Date.now() / 1000),
    items: [item],
  };
  return { story, tray: [story] };
}

export function findActiveStoryMedia(): MediaEl | null {
  const route = currentRoute();
  if (route.kind !== 'stories' && route.kind !== 'highlight') return null;

  let best: MediaEl | null = null;
  let bestScore = 0;

  for (const el of document.querySelectorAll<MediaEl>('video, img')) {
    if (isOwnUi(el) || isStoryPreview(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < LIMITS.minMediaSizePx || r.height < LIMITS.minMediaSizePx) continue;
    if (r.bottom <= 0 || r.top >= innerHeight) continue;
    const area = r.width * r.height + (el instanceof HTMLVideoElement ? 1_000_000 : 0);
    if (area > bestScore) {
      bestScore = area;
      best = el;
    }
  }
  return best;
}

export function contextFor(el: MediaEl): StoryContext | null {
  const route = currentRoute();
  if (route.kind !== 'stories' && route.kind !== 'highlight') return null;
  if (isStoryPreview(el)) return null;

  if (route.kind === 'stories' && route.username) {
    const username = route.username;
    return { el, reelId: (offline) => getUserId(username, offline), username, storyId: route.storyId };
  }
  if (route.kind === 'highlight' && route.highlightId) {
    const id = `highlight:${route.highlightId}`;
    return { el, reelId: async () => id, username: `highlight_${route.highlightId}` };
  }
  return null;
}

export function matchIndex(items: StoryMediaItem[], el: MediaEl): number {
  if (el instanceof HTMLImageElement) {
    const key = cdnFileKey(el.currentSrc || el.src);
    return key ? items.findIndex((it) => cdnFileKey(it.url) === key) : -1;
  }
  const src = el.currentSrc || el.src;
  if (src && !src.startsWith('blob:')) {
    const key = cdnFileKey(src);
    const i = items.findIndex((it) => it.type === 'video' && cdnFileKey(it.url) === key);
    if (i >= 0) return i;
  }
  const videos = items.map((it, i) => ({ it, i })).filter((x) => x.it.type === 'video');
  if (videos.length === 1) return videos[0].i;
  if (Number.isFinite(el.duration) && el.duration > 0) {
    let best = -1;
    let bestDiff = 1.5;
    for (const { it, i } of videos) {
      const diff = Math.abs((it.duration ?? -99) - el.duration);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = i;
      }
    }
    if (best >= 0) return best;
  }
  return videos[0]?.i ?? -1;
}

export async function resolveStory(ctx: StoryContext, offline = false): Promise<StoryTarget> {
  let tray: StoryEntry[];
  try {
    tray = await getReelItems(await ctx.reelId(offline), offline);
  } catch (e) {
    if (!offline) {
      const fallback = domImageFallback(ctx);
      if (fallback) return fallback;
    }
    throw e;
  }
  if (!tray.length) {
    if (!offline) {
      const fallback = domImageFallback(ctx);
      if (fallback) return fallback;
    }
    throw new Error('No stories found');
  }
  let i = ctx.storyId ? tray.findIndex((s) => s.id === ctx.storyId) : -1;
  if (i < 0) {
    const withItems = tray.flatMap((s, at) => (s.items[0] ? [{ item: s.items[0], at }] : []));
    const j = matchIndex(
      withItems.map((x) => x.item),
      ctx.el,
    );
    i = j < 0 ? -1 : withItems[j].at;
  }
  if (i < 0 && tray.length > 1) {
    if (!offline) {
      const fallback = domImageFallback(ctx);
      if (fallback) return fallback;
    }
    throw new Error("Couldn't identify the active story. It may have expired.");
  }
  return { story: tray[Math.max(0, i)], tray };
}
