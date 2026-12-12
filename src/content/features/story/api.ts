import { LIMITS, STORAGE_KEYS, TIMINGS } from '@shared/config/constants';
import { IG_COOKIES, IG_ENDPOINTS, IG_STORAGE_KEYS } from '@shared/config/instagram';
import { isExtensionContextValid } from '@shared/contracts/messages';
import type { StoryEntry } from '@shared/contracts/types';
import type { KnownUser } from '@shared/instagram/relay';
import { bridge, bridgeSafe, onPage } from '../../core/bridge';
import { randomPageId, restHeaders } from '../../core/headers';
import { profileIdFromHtml } from '../../core/profile-page';
import { isChallengeUrl, isRateLimited, type FailBody } from '../../core/rate-limit';
import { normalizeStory, type ApiMedia } from './media';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public rateLimited = false,
  ) {
    super(message);
  }
}

class NotLoaded extends ApiError {
  constructor() {
    super('Not loaded by Instagram yet', 0);
  }
}

const pageId = randomPageId();
let asbd: string | undefined;
onPage('asbd', (m) => (asbd = m.value));

function stored(area: () => Storage, key: string): string | null {
  try {
    return area().getItem(key);
  } catch {
    return null;
  }
}

function cookie(name: string): string | undefined {
  try {
    return document.cookie
      .split('; ')
      .find((c) => c.startsWith(`${name}=`))
      ?.slice(name.length + 1);
  } catch {
    return undefined;
  }
}

const RATE_LIMIT_MSG = 'Instagram is rate-limiting requests. StoryVault paused for 30 minutes.';
let cooldownUntil = 0;

const cooldownLoaded = (async () => {
  if (!isExtensionContextValid()) return 0;
  try {
    const r = await chrome.storage.local.get(STORAGE_KEYS.rateLimitUntil);
    cooldownUntil = Math.max(cooldownUntil, Number(r[STORAGE_KEYS.rateLimitUntil]) || 0);
    return cooldownUntil;
  } catch {
    return 0;
  }
})();

try {
  if (isExtensionContextValid()) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && STORAGE_KEYS.rateLimitUntil in changes) {
        cooldownUntil = Number(changes[STORAGE_KEYS.rateLimitUntil].newValue) || 0;
      }
    });
  }
} catch {
}

function startCooldown(ms: number = TIMINGS.cooldownMs): void {
  cooldownUntil = Math.max(cooldownUntil, Date.now() + ms);
  if (isExtensionContextValid()) {
    chrome.storage.local.set({ [STORAGE_KEYS.rateLimitUntil]: cooldownUntil }).catch(() => {});
  }
}

async function assertNotCoolingDown(): Promise<void> {
  await cooldownLoaded;
  if (Date.now() < cooldownUntil) {
    const mins = Math.ceil((cooldownUntil - Date.now()) / 60000);
    throw new ApiError(`Instagram rate-limited requests recently. Paused for ${mins} more min.`, 429, true);
  }
}

async function igGet<T>(path: string): Promise<T> {
  await assertNotCoolingDown();
  const res = await fetch(path, {
    credentials: 'include',
    headers: restHeaders({
      csrf: cookie(IG_COOKIES.csrfToken),
      claim: stored(() => sessionStorage, IG_STORAGE_KEYS.claim),
      session: stored(() => localStorage, IG_STORAGE_KEYS.session),
      tab: stored(() => sessionStorage, IG_STORAGE_KEYS.tabId),
      pageId,
      maxTouchPoints: navigator.maxTouchPoints ?? 0,
      asbd,
    }),
  });
  if (res.status === 429) {
    startCooldown();
    throw new ApiError(RATE_LIMIT_MSG, 429, true);
  }
  if (res.redirected && isChallengeUrl(res.url)) {
    startCooldown();
    throw new ApiError('Instagram requires account confirmation. Finish the check on instagram.com first.', res.status, true);
  }
  if (res.status === 401) throw new ApiError('Make sure you are logged in to Instagram.', 401);
  const text = await res.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ApiError(res.redirected ? 'Not logged in to Instagram.' : `Unexpected response (${res.status})`, res.status);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ApiError(`Unexpected response (${res.status})`, res.status);
  }
  const json = parsed as Record<string, unknown>;
  if (!res.ok || json.status === 'fail') {
    const msg = typeof json.message === 'string' ? json.message : `Request failed (${res.status})`;
    const limited = isRateLimited(json as FailBody);
    if (limited) startCooldown();
    throw new ApiError(limited ? `Instagram blocked the request: ${msg}` : msg, res.status, limited);
  }
  return json as T;
}

async function profileIdFromPage(username: string): Promise<string | undefined> {
  await assertNotCoolingDown();
  const res = await fetch(`/${encodeURIComponent(username)}/`, { credentials: 'include' });
  if (res.status === 429 || (res.redirected && isChallengeUrl(res.url))) {
    res.body?.cancel().catch(() => {});
    startCooldown();
    throw new ApiError(RATE_LIMIT_MSG, 429, true);
  }
  if (!res.ok || !res.body) return undefined;
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let html = '';
  try {
    while (html.length < LIMITS.profileHtmlScanBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      html += value;
      const hit = profileIdFromHtml(html);
      if (hit) return hit;
    }
  } catch {
    return undefined;
  } finally {
    reader.cancel().catch(() => {});
  }
  return undefined;
}

const userIdCache = new Map<string, Promise<string>>();

function knownUser(username: string): Promise<KnownUser | null> {
  return bridgeSafe<KnownUser | null>('getUser', { username }, null);
}

export async function getUserId(username: string, offline = false): Promise<string> {
  const key = username.toLowerCase();
  if (offline && !userIdCache.has(key)) {
    const known = await knownUser(username);
    if (!known?.id) throw new NotLoaded();
    userIdCache.set(key, Promise.resolve(known.id));
  }
  let p = userIdCache.get(key);
  if (!p) {
    p = (async () => {
      const known = await knownUser(username);
      if (known?.id) return known.id;
      const id = await profileIdFromPage(username);
      if (!id) throw new ApiError('User not found', 404);
      return id;
    })();
    userIdCache.set(key, p);
    p.catch(() => userIdCache.delete(key));
  }
  return p;
}

type Reel = { items?: ApiMedia[]; user?: { username?: string } };
interface ReelsMediaResponse {
  reels?: Record<string, Reel>;
  reels_media?: (Reel & { id: string })[];
}

const reelCache = new Map<string, { at: number; items: Promise<StoryEntry[]> }>();

function reelStories(reel: Reel | undefined): StoryEntry[] {
  if (!reel || !Array.isArray(reel.items)) return [];
  const owner = reel.user?.username;
  return reel.items
    .filter((m): m is ApiMedia => Boolean(m && typeof m === 'object'))
    .map((m) => {
      const story = normalizeStory(m);
      if (owner && story.username === 'unknown') story.username = owner;
      return story;
    })
    .filter((s) => s.items.length > 0);
}

async function fetchReel(reelId: string): Promise<StoryEntry[]> {
  await assertNotCoolingDown();
  try {
    const reel = await bridge<Reel | null>('reelMedia', { id: reelId }, TIMINGS.reelFetchTimeoutMs);
    const stories = reelStories(reel ?? undefined);
    if (stories.length) return stories;
  } catch (e) {
    if ((e as Error).message === 'RATE_LIMITED') {
      startCooldown();
      throw new ApiError(RATE_LIMIT_MSG, 429, true);
    }
  }
  const data = await igGet<ReelsMediaResponse>(`${IG_ENDPOINTS.restReelsMedia}?reel_ids=${encodeURIComponent(reelId)}`);
  const restReel =
    data.reels?.[reelId] ??
    (Array.isArray(data.reels_media) ? data.reels_media.find((r) => r.id === reelId) ?? data.reels_media[0] : undefined);
  return reelStories(restReel);
}

async function loadReel(reelId: string, offline: boolean): Promise<StoryEntry[]> {
  const known = await bridgeSafe<Reel | null>('getReel', { id: reelId }, null);
  const stories = reelStories(known ?? undefined);
  if (stories.length) return stories;
  if (offline) throw new NotLoaded();
  return fetchReel(reelId);
}

export function getReelItems(reelId: string, offline = false): Promise<StoryEntry[]> {
  const hit = reelCache.get(reelId);
  if (hit && Date.now() - hit.at < TIMINGS.reelCacheTtlMs) return hit.items;
  const items = loadReel(reelId, offline);
  const remember = () => void reelCache.set(reelId, { at: Date.now(), items });
  if (offline) items.then(remember, () => {});
  else {
    remember();
    items.catch(() => reelCache.delete(reelId));
  }
  return items;
}
