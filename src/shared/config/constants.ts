export const STORAGE_KEYS = {
  settings: 'sv.settings',
  downloadQueue: 'sv.downloadQueue',
  rateLimitUntil: 'sv.rateLimitedUntil',
  blockedCount: 'sv.blockedCount',
} as const;

export const CHANNEL_TOKENS = {
  handshake: 'sv-port',
  retry: 'sv-port?',
} as const;

export const DNR_RULE_IDS = {
  storySeenBlock: 1,
  cdnReferer: 2,
} as const;

export const BADGE_CONFIG = {
  anonText: 'ANON',
  anonBgColor: '#10b981',
  anonTextColor: '#ffffff',
  titleOn: 'StoryVault — Anonymous mode ON',
  titleOff: 'StoryVault — Anonymous mode OFF',
} as const;

export const LIMITS = {
  maxConcurrentDownloads: 3,
  maxSegmentLength: 120,
  minMediaSizePx: 100,
  profileHtmlScanBytes: 600_000,
  relayMaxDepth: 6,
  relayMediaDepth: 3,
  relayMaxTries: 20,
  fiberMaxWalk: 2000,
  storyHeaderOffsetPx: 64,
  minVisibleToolbarSpacePx: 40,
} as const;

export const TIMINGS = {
  cooldownMs: 30 * 60 * 1000,
  reelCacheTtlMs: 2 * 60 * 1000,
  bridgeTimeoutMs: 20_000,
  bridgeSafeTimeoutMs: 3_000,
  reelFetchTimeoutMs: 30_000,
  portRetryMs: 2_000,
  routePollMs: 400,
  hoverHideMs: 250,
  toolbarDwellMs: 300,
  relayRetryMs: 1_000,
  toastDefaultMs: 3_200,
  toastInfoMs: 2_500,
  toastErrorMs: 5_000,
  toastRemoveMs: 200,
} as const;
