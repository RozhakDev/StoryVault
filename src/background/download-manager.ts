import { LIMITS, STORAGE_KEYS } from '@shared/config/constants';
import { IG_ALLOWED_MEDIA_HOSTS } from '@shared/config/instagram';
import type { DownloadResponse } from '@shared/contracts/messages';
import type { DownloadTask } from '@shared/contracts/types';

let queue: DownloadTask[] = [];
const active = new Set<number>();
let pumping = false;

export function isAllowedMediaUrl(url: string): boolean {
  if (typeof url !== 'string' || !url) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && IG_ALLOWED_MEDIA_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

function isValidTask(t: unknown): t is DownloadTask {
  if (!t || typeof t !== 'object') return false;
  const rec = t as Record<string, unknown>;
  return typeof rec.url === 'string' && typeof rec.filename === 'string' && rec.filename.trim().length > 0;
}

function findBlockedTask(tasks: DownloadTask[]): DownloadTask | undefined {
  return tasks.find((t) => !isAllowedMediaUrl(t.url));
}

const restored = (async () => {
  try {
    const saved = (await chrome.storage.session.get(STORAGE_KEYS.downloadQueue))[STORAGE_KEYS.downloadQueue] as
      | { queue?: unknown; active?: unknown }
      | undefined;
    if (!saved || typeof saved !== 'object') return;
    if (Array.isArray(saved.queue)) {
      const valid = saved.queue.filter((t): t is DownloadTask => isValidTask(t) && isAllowedMediaUrl(t.url));
      queue = [...valid, ...queue];
    }
    if (Array.isArray(saved.active)) {
      for (const id of saved.active) {
        if (typeof id !== 'number') continue;
        const [item] = await chrome.downloads.search({ id });
        if (item?.state === 'in_progress') active.add(id);
      }
    }
  } catch (e) {
    console.warn('[StoryVault] download queue restore failed', e);
  }
})();

function persist(): void {
  chrome.storage.session
    .set({ [STORAGE_KEYS.downloadQueue]: { queue, active: [...active] } })
    .catch((e) => console.warn('[StoryVault] download queue save failed', e));
}

async function pump(): Promise<void> {
  await restored;
  if (pumping) return;
  pumping = true;
  try {
    while (queue.length && active.size < LIMITS.maxConcurrentDownloads) {
      const task = queue.shift()!;
      try {
        const id = await chrome.downloads.download({
          url: task.url,
          filename: task.filename,
          saveAs: task.saveAs,
          conflictAction: 'uniquify',
        });
        if (id !== undefined) active.add(id);
      } catch (e) {
        console.warn('[StoryVault] download failed', task.filename, e);
      }
      persist();
    }
  } finally {
    pumping = false;
  }
}

export function enqueueDownloads(tasks: unknown): DownloadResponse {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    return { ok: false, error: 'Nothing to download.' };
  }
  if (!tasks.every(isValidTask)) {
    return { ok: false, error: 'Invalid download payload.' };
  }
  const blocked = findBlockedTask(tasks);
  if (blocked) {
    console.warn('[StoryVault] blocked download from', blocked.url.slice(0, 100));
    return { ok: false, error: 'StoryVault only downloads media from Instagram.' };
  }
  void restored
    .then(() => {
      queue.push(...tasks);
      persist();
      return pump();
    })
    .catch((e) => console.warn('[StoryVault] enqueue failed', e));
  return { ok: true, count: tasks.length };
}

export function registerDownloadListeners(): void {
  chrome.downloads.onChanged.addListener((delta) => {
    const state = delta.state?.current;
    if (state !== 'complete' && state !== 'interrupted') return;
    void restored
      .then(() => {
        if (active.delete(delta.id)) persist();
        return pump();
      })
      .catch((e) => console.warn('[StoryVault] download change handler failed', e));
  });
  void restored.then(pump).catch((e) => console.warn('[StoryVault] initial pump failed', e));
}
