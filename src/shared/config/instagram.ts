export const IG_ORIGIN = 'https://www.instagram.com/';

export const IG_PAGE_MATCHES = ['https://www.instagram.com/*'];

export const IG_HOST_PERMISSIONS = [
  'https://*.instagram.com/*',
  'https://*.cdninstagram.com/*',
  'https://*.fbcdn.net/*',
];

export const IG_CDN_DOMAINS = ['cdninstagram.com', 'fbcdn.net'];
export const IG_ALLOWED_MEDIA_HOSTS = ['cdninstagram.com', 'fbcdn.net', 'fbsbx.com'] as const;

export const IG_APP_ID = '936619743392459';
export const IG_ASBD_FALLBACK = '359341';
export const IG_REEL_QUERY_NAME = 'PolarisStoriesV3ReelPageStandaloneQuery';
export const IG_REEL_DOC_ID = '39989351314045574';

export const IG_ENDPOINTS = {
  graphql: '/graphql/query',
  restReelsMedia: '/api/v1/feed/reels_media/',
} as const;

export const IG_COOKIES = {
  csrfToken: 'csrftoken',
  userId: 'ds_user_id',
} as const;

export const IG_STORAGE_KEYS = {
  claim: 'www-claim-v2',
  session: 'Session',
  tabId: 'TabId',
} as const;

export const IG_PATTERNS = {
  apiPath: /graphql|\/api\/v[12]\//,
  seenUrl: /stories\/reel\/seen|media\/seen/i,
  seenOp: /(stor(y|ies)|reel).*seen|seen.*(stor(y|ies)|reel)/i,
  dnrSeenRegex: '^https://(www\\.|i\\.)?instagram\\.com/api/v[12]/(stories/reel/seen|media/seen)',
  challengePath: /^\/(challenge|accounts\/suspended)\//,
  challengeFullUrl: /^https:\/\/[^/]+\/(challenge|accounts\/suspended)\//,
  profileIdHtml: /"page_logging":\{"name":"profilePage","params":\{[^}]*?"profile_id":"(\d+)"/,
} as const;

export const STORY_CONTROL_LABELS = {
  pause: ['Pause', 'Pausar', 'Pausieren', 'Pausa', 'Jeda', 'Пауза', '一時停止', '일시 정지', '暂停', 'إيقاف مؤقت'] as readonly string[],
  play: ['Play', 'Reproducir', 'Lire', 'Abspielen', 'Riproduci', 'Putar', 'Воспроизвести', '再生', '재생', '播放', 'تشغيل'] as readonly string[],
} as const;
