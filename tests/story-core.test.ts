import { describe, expect, it } from 'vitest';
import { sanitizeSegment, storyFilename } from '../src/content/features/story/filename';
import { extFromUrl, normalizeStory, pickBest } from '../src/content/features/story/media';
import { parseRoute } from '../src/content/core/router';
import { isChallengeUrl, isRateLimited } from '../src/content/core/rate-limit';
import { denormalize, findReel, findUser, type RelaySource } from '@shared/instagram/relay';

describe('story core utilities', () => {
  it('renders flat filenames without folders and sanitizes illegal characters', () => {
    const story = { id: '99', username: 'priv:user', takenAt: Date.UTC(2026, 0, 10, 12) / 1000, items: [] };
    const item = { url: 'https://cdn/v.mp4', type: 'video' as const, width: 720, height: 1280, ext: 'mp4', id: '99' };
    const name = storyFilename(story, item);
    expect(name).toMatch(/^priv_user_2026-01-(09|10)_99\.mp4$/);
    expect(name.includes('/')).toBe(false);
    expect(sanitizeSegment('a<b>c|d?.')).toBe('a_b_c_d_');
  });

  it('normalizes story image & video candidates', () => {
    const best = pickBest([
      { url: 'https://cdn/s.jpg', width: 320, height: 320 },
      { url: 'https://cdn/l.jpg', width: 1080, height: 1920 },
    ]);
    expect(best?.width).toBe(1080);
    expect(extFromUrl('https://cdn/v.mp4?x=1', 'bin')).toBe('mp4');
    const story = normalizeStory({
      pk: '7_1',
      media_type: 2,
      video_duration: 14,
      user: { username: 'alice' },
      video_versions: [{ url: 'https://cdn/v.mp4', width: 720, height: 1280 }],
    });
    expect(story.id).toBe('7');
    expect(story.items[0]).toMatchObject({ type: 'video', ext: 'mp4', duration: 14 });
  });

  it('parses story and highlight routes only', () => {
    expect(parseRoute('/stories/alice/123/')).toEqual({ kind: 'stories', username: 'alice', storyId: '123' });
    expect(parseRoute('/stories/highlights/999/')).toEqual({ kind: 'highlight', highlightId: '999' });
    expect(parseRoute('/alice/')).toEqual({ kind: 'other' });
  });

  it('detects rate limits and challenge redirects', () => {
    expect(isRateLimited({ message: 'feedback_required' })).toBe(true);
    expect(isRateLimited({ spam: true })).toBe(true);
    expect(isRateLimited({ message: 'not_found' })).toBe(false);
    expect(isChallengeUrl('https://www.instagram.com/challenge/123/')).toBe(true);
    expect(isChallengeUrl('https://www.instagram.com/stories/alice/')).toBe(false);
  });

  it('reads story tray and user from Relay store', () => {
    const records: Record<string, Record<string, unknown>> = {
      'm:1': { __id: 'm:1', pk: '1', media_type: 1, image_versions2: { __ref: 'iv:1' } },
      'iv:1': { candidates: [{ url: 'https://cdn/1.jpg', width: 1080, height: 1920 }] },
      'u:9': { pk: '9', username: 'PrivateFriend' },
      'r:9': { id: '9', items: { __refs: ['m:1'] }, user: { __ref: 'u:9' } },
    };
    const src: RelaySource = { get: (id) => records[id], getRecordIDs: () => Object.keys(records) };
    expect(findUser(src, 'privatefriend')).toEqual({ id: '9' });
    const reel = findReel(src, '9');
    expect(reel?.items).toHaveLength(1);
    expect(reel?.user?.username).toBe('PrivateFriend');
    expect(denormalize(src, records['m:1'])).toBeTruthy();
  });
});
