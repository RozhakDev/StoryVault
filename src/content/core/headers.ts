import { IG_APP_ID, IG_ASBD_FALLBACK } from '@shared/config/instagram';

export interface HeaderSource {
  csrf?: string;
  claim?: string | null;
  session?: string | null;
  tab?: string | null;
  pageId: string;
  maxTouchPoints: number;
  asbd?: string;
}

const ID_RE = /^[a-z0-9]+$/i;
const PAGE_ID_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz';
const PAGE_ID_LEN = 6;

export function restHeaders(src: HeaderSource): Record<string, string> {
  const h: Record<string, string> = {
    'X-CSRFToken': src.csrf ?? '',
    'X-IG-App-ID': IG_APP_ID,
    'X-ASBD-ID': src.asbd || IG_ASBD_FALLBACK,
    'X-IG-WWW-Claim': src.claim || '0',
  };
  const session = src.session?.split(':')[0];
  if (session && ID_RE.test(session) && src.tab && ID_RE.test(src.tab)) {
    h['X-Web-Session-ID'] = `${session}:${src.tab}:${src.pageId}`;
  }
  h['X-IG-Max-Touch-Points'] = String(src.maxTouchPoints);
  h.Accept = '*/*';
  h['X-Requested-With'] = 'XMLHttpRequest';
  return h;
}

export function randomPageId(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < PAGE_ID_LEN; i++) s += PAGE_ID_CHARS[Math.floor(rand() * PAGE_ID_CHARS.length)];
  return s;
}
