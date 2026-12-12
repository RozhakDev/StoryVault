import { LIMITS } from '@shared/config/constants';
import type { StoryEntry, StoryMediaItem } from '@shared/contracts/types';

const ILLEGAL = /[\\:*?"<>|\u0000-\u001f]/g;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function sanitizeSegment(s: string): string {
  return s.replace(ILLEGAL, '_').replace(/\//g, '_').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, LIMITS.maxSegmentLength) || '_';
}

export function storyFilename(story: StoryEntry, item: StoryMediaItem): string {
  const d = new Date((story.takenAt || Date.now() / 1000) * 1000);
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const user = sanitizeSegment(story.username);
  const id = sanitizeSegment(item.id || story.id);
  return `${user}_${date}_${id}.${item.ext}`;
}
