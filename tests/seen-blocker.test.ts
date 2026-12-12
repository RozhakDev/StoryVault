// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { decodeBodyText, isSeenRequest } from '../src/injected/seen-blocker';

describe('seen-blocker', () => {
  it('blocks REST story seen endpoints', () => {
    expect(isSeenRequest('https://www.instagram.com/api/v1/stories/reel/seen', '')).toBe(true);
    expect(isSeenRequest('https://i.instagram.com/api/v2/media/seen/', '')).toBe(true);
  });

  it('blocks GraphQL story seen mutations', () => {
    expect(isSeenRequest('/api/graphql', 'fb_api_req_friendly_name=PolarisStoriesV3SeenMutation&variables=%7B%7D')).toBe(true);
    expect(isSeenRequest('/graphql/query', 'fb_api_req_friendly_name=PolarisAPIReelSeenMutation')).toBe(true);
  });

  it('decodes Uint8Array and ArrayBuffer GraphQL payloads', () => {
    const encoded = new TextEncoder().encode('fb_api_req_friendly_name=PolarisStoriesV3SeenMutation');
    expect(isSeenRequest('/api/graphql', decodeBodyText(encoded))).toBe(true);
    expect(isSeenRequest('/api/graphql', decodeBodyText(encoded.buffer))).toBe(true);
  });

  it('allows read-only story queries', () => {
    expect(isSeenRequest('/graphql/query', 'fb_api_req_friendly_name=PolarisStoriesV3ReelPageStandaloneQuery')).toBe(false);
    expect(isSeenRequest('/api/v1/feed/reels_media/?reel_ids=123', '')).toBe(false);
  });
});
