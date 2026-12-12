import {
  IG_APP_ID,
  IG_ASBD_FALLBACK,
  IG_COOKIES,
  IG_ENDPOINTS,
  IG_PATTERNS,
  IG_REEL_DOC_ID,
  IG_REEL_QUERY_NAME,
} from '@shared/config/instagram';
import type { NetHookState } from './seen-blocker';
import { apply, nativeFetch, natives } from './stealth';

interface IgModuleLoader {
  require?: (moduleName: string) => { token?: string; client_revision?: string | number } | undefined;
}

interface GraphqlReelResponse {
  errors?: { message?: string }[];
  data?: {
    xdt_api__v1__feed__reels_media?: {
      reels_media?: { id?: unknown; items?: unknown[]; user?: { username?: string } }[];
    };
  };
}

const isCheckpointed = (res: Response): boolean =>
  res.redirected && IG_PATTERNS.challengeFullUrl.test(res.url);

function cookie(name: string): string {
  try {
    const hit = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
    return hit ? hit.slice(name.length + 1) : '';
  } catch {
    return '';
  }
}

function jazoest(dtsg: string): string {
  let sum = 0;
  for (let i = 0; i < dtsg.length; i++) sum += dtsg.charCodeAt(i);
  return `2${sum}`;
}

function sessionTokens(state: NetHookState): { fb_dtsg?: string; lsd?: string; rev?: string } {
  const out: { fb_dtsg?: string; lsd?: string; rev?: string } = {
    fb_dtsg: state.tokens.fb_dtsg,
    lsd: state.tokens.lsd,
  };
  try {
    const req = (window as unknown as IgModuleLoader).require;
    if (typeof req === 'function') {
      out.fb_dtsg ||= req('DTSGInitialData')?.token;
      out.lsd ||= req('LSD')?.token;
      out.rev = String(req('SiteData')?.client_revision ?? '') || undefined;
    }
  } catch {
  }
  if (!out.fb_dtsg || !out.lsd) {
    for (const sc of document.scripts) {
      const text = sc.textContent ?? '';
      if (!text.includes('"token"')) continue;
      out.fb_dtsg ||= /"DTSGInitialData",\[\],\{"token":"([^"]+)"/.exec(text)?.[1] ?? /"dtsg":\{"token":"([^"]+)"/.exec(text)?.[1];
      out.lsd ||= /"LSD",\[\],\{"token":"([^"]+)"/.exec(text)?.[1];
      out.rev ||= /"client_revision":(\d+)/.exec(text)?.[1];
      if (out.fb_dtsg && out.lsd) break;
    }
  }
  return out;
}

function buildFromTemplate(
  state: NetHookState,
  vars: Record<string, unknown>,
  lsd: string,
): { url: string; params: URLSearchParams; headers: Record<string, string> } | null {
  const tpl = state.templates.get(IG_REEL_QUERY_NAME);
  if (!tpl) return null;
  try {
    const params = new URLSearchParams(tpl.body);
    const parsed = apply(natives.parse, JSON, [params.get('variables') ?? '{}']);
    const old = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    params.set('variables', apply(natives.stringify, JSON, [{ ...old, ...vars }]));
    for (const [k, v] of Object.entries(state.tokens)) if (params.has(k)) params.set(k, v);
    if (params.has('__req')) params.set('__req', (++state.lastReq).toString(36));
    const headers = { ...tpl.headers };
    for (const k of Object.keys(headers)) if (/^x-fb-lsd$/i.test(k)) headers[k] = lsd;
    return { url: tpl.url, params, headers };
  } catch {
    state.templates.delete(IG_REEL_QUERY_NAME);
    return null;
  }
}

export async function fetchStoryTray(
  id: string,
  state: NetHookState,
): Promise<{ items?: unknown[]; user?: { username?: string } } | null> {
  const t = sessionTokens(state);
  if (!t.fb_dtsg || !t.lsd) throw new Error('NO_SESSION');

  const vars: Record<string, unknown> = {
    reel_ids_arr: [id],
    media_id: undefined,
    __relay_internal__pv__PolarisCommunityNoteStoriesLabelEnabledrelayprovider: false,
  };

  let url: string = IG_ENDPOINTS.graphql;
  let params: URLSearchParams;
  let headers: Record<string, string>;
  const fromTpl = buildFromTemplate(state, vars, t.lsd);

  if (fromTpl) {
    url = fromTpl.url;
    params = fromTpl.params;
    headers = fromTpl.headers;
  } else {
    params = new URLSearchParams({
      av: cookie(IG_COOKIES.userId),
      __d: 'www',
      __user: '0',
      __a: '1',
      __comet_req: '7',
      fb_dtsg: t.fb_dtsg,
      jazoest: jazoest(t.fb_dtsg),
      lsd: t.lsd,
      fb_api_caller_class: 'RelayModern',
      fb_api_req_friendly_name: IG_REEL_QUERY_NAME,
      variables: apply(natives.stringify, JSON, [vars]),
      server_timestamps: 'true',
      doc_id: IG_REEL_DOC_ID,
    });
    if (t.rev) {
      params.set('__rev', t.rev);
      params.set('__spin_r', t.rev);
    }
    headers = {
      'content-type': 'application/x-www-form-urlencoded',
      'x-csrftoken': cookie(IG_COOKIES.csrfToken),
      'x-fb-friendly-name': IG_REEL_QUERY_NAME,
      'x-fb-lsd': t.lsd,
      'x-ig-app-id': IG_APP_ID,
      'x-asbd-id': state.asbd || IG_ASBD_FALLBACK,
    };
  }

  const res = await nativeFetch(url, { method: 'POST', credentials: 'include', headers, body: params.toString() });
  if (res.status === 429 || isCheckpointed(res)) throw new Error('RATE_LIMITED');
  const text = await res.text();
  let parsed: unknown;
  try {
    parsed = apply(natives.parse, JSON, [text.startsWith('for (;;);') ? text.slice(9) : text]);
  } catch {
    throw new Error('INVALID_RESPONSE');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('INVALID_RESPONSE');
  const json = parsed as GraphqlReelResponse;
  if (json.errors?.length && !json.data) throw new Error(json.errors[0]?.message ?? 'GraphQL error');
  const reels = json.data?.xdt_api__v1__feed__reels_media?.reels_media;
  if (!Array.isArray(reels)) return null;
  return reels.find((r) => String(r?.id) === id) ?? reels[0] ?? null;
}
