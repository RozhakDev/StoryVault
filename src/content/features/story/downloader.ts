import { TIMINGS } from '@shared/config/constants';
import { sendBackgroundMessage, type ActionResponse } from '@shared/contracts/messages';
import type { DownloadTask, StoryEntry } from '@shared/contracts/types';
import { toast } from '../../ui/toast';
import { storyFilename } from './filename';
import { resolveStory, type StoryContext } from './resolve';

function tasksForStory(story: StoryEntry, saveAs = false): DownloadTask[] {
  return story.items.map((item) => ({
    url: item.url,
    filename: storyFilename(story, item),
    saveAs,
  }));
}

async function dispatchDownloads(tasks: DownloadTask[]): Promise<ActionResponse> {
  if (!tasks.length) {
    toast('Nothing to save', 'error');
    return { ok: false, error: 'Nothing to save.' };
  }
  const t = toast(`Saving ${tasks.length} file${tasks.length > 1 ? 's' : ''}…`, 'info', TIMINGS.toastInfoMs);
  try {
    const res = await sendBackgroundMessage({ type: 'DOWNLOAD_MEDIA', payload: { tasks } });
    if (!res?.ok) throw new Error(res?.error ?? 'Download failed');
    return { ok: true };
  } catch (e) {
    t.close();
    const message = (e as Error).message || 'Download failed';
    toast(`Save failed: ${message}`, 'error', TIMINGS.toastErrorMs);
    return { ok: false, error: message };
  }
}

export async function downloadCurrentStory(ctx: StoryContext): Promise<ActionResponse> {
  try {
    const { story } = await resolveStory(ctx);
    return await dispatchDownloads(tasksForStory(story, true));
  } catch (e) {
    const message = (e as Error).message || 'Could not save story';
    toast(message, 'error', TIMINGS.toastErrorMs);
    return { ok: false, error: message };
  }
}

export async function downloadAllStories(ctx: StoryContext): Promise<ActionResponse> {
  try {
    const { tray } = await resolveStory(ctx);
    const tasks = tray.flatMap((s) => tasksForStory(s, false));
    return await dispatchDownloads(tasks);
  } catch (e) {
    const message = (e as Error).message || 'Could not save stories';
    toast(message, 'error', TIMINGS.toastErrorMs);
    return { ok: false, error: message };
  }
}

export async function hasMultipleStories(ctx: StoryContext, offline = false): Promise<boolean> {
  try {
    const { tray } = await resolveStory(ctx, offline);
    return tray.length > 1;
  } catch {
    return false;
  }
}
