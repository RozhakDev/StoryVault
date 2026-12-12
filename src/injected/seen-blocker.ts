import { IG_PATTERNS, IG_REEL_QUERY_NAME } from '@shared/config/instagram';
import { apply, defineProperty, disguise, dispatchLater, later, natives, replace } from './stealth';

export interface CapturedTemplate {
  url: string;
  body: string;
  headers: Record<string, string>;
}

export interface NetHookState {
  tokens: Record<string, string>;
  templates: Map<string, CapturedTemplate>;
  lastReq: number;
  asbd: string;
}

const FAKE_OK = '{"status":"ok","data":{}}';
const JSON_TYPE = 'application/json; charset=utf-8';
const SESSION_TOKEN_KEYS = ['fb_dtsg', 'lsd', 'jazoest'] as const;

export function decodeBodyText(body: unknown): string {
  if (typeof body === 'string') return body;
  if (body instanceof URLSearchParams) return body.toString();
  if (body instanceof FormData) {
    const p = new URLSearchParams();
    body.forEach((v, k) => typeof v === 'string' && p.append(k, v));
    return p.toString();
  }
  if (body instanceof ArrayBuffer) {
    try {
      return new TextDecoder().decode(new Uint8Array(body));
    } catch {
      return '';
    }
  }
  if (ArrayBuffer.isView(body)) {
    try {
      return new TextDecoder().decode(new Uint8Array(body.buffer, body.byteOffset, body.byteLength));
    } catch {
      return '';
    }
  }
  return '';
}

function friendlyName(text: string): string {
  const m = /(?:^|&)fb_api_req_friendly_name=([^&]+)/.exec(text);
  if (!m) return '';
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

export function isSeenRequest(url: string, body: string): boolean {
  return IG_PATTERNS.seenUrl.test(url) || (IG_PATTERNS.apiPath.test(url) && IG_PATTERNS.seenOp.test(friendlyName(body)));
}

function absolute(url: string): string {
  try {
    return new URL(url, location.href).href;
  } catch {
    return url;
  }
}

function answerFetch(url: string, body: string): Response {
  const res = new Response(body, { status: 200, headers: { 'content-type': JSON_TYPE } });
  defineProperty(res, 'url', { value: absolute(url), configurable: true });
  defineProperty(res, 'type', { value: 'basic', configurable: true });
  return res;
}

function safeParseJson(body: string): unknown {
  try {
    return apply(natives.parse, JSON, [body]);
  } catch {
    return null;
  }
}

function answerXhr(xhr: XMLHttpRequest, url: string, body: string): void {
  let state = 1;
  const text = () => (xhr.responseType === '' || xhr.responseType === 'text' ? body : '');
  const props: Record<string, () => unknown> = {
    readyState: () => state,
    status: () => (state >= 2 ? 200 : 0),
    statusText: () => '',
    responseURL: () => (state >= 2 ? absolute(url) : ''),
    responseText: () => (state >= 3 ? text() : ''),
    response: () => (state < 4 ? (state >= 3 ? text() : '') : xhr.responseType === 'json' ? safeParseJson(body) : body),
  };
  for (const [k, get] of Object.entries(props)) defineProperty(xhr, k, { get, configurable: true });
  defineProperty(xhr, 'getResponseHeader', { value: (name: string) => (state >= 2 && /^content-type$/i.test(name) ? JSON_TYPE : null), configurable: true });
  defineProperty(xhr, 'getAllResponseHeaders', { value: () => (state >= 2 ? `content-type: ${JSON_TYPE}\r\n` : ''), configurable: true });

  const progress = (type: string) => new ProgressEvent(type, { lengthComputable: true, loaded: body.length, total: body.length });
  dispatchLater(xhr, progress('loadstart'));
  later(() => (state = 2));
  dispatchLater(xhr, new Event('readystatechange'));
  later(() => (state = 3));
  dispatchLater(xhr, new Event('readystatechange'));
  dispatchLater(xhr, progress('progress'));
  later(() => (state = 4));
  dispatchLater(xhr, new Event('readystatechange'));
  dispatchLater(xhr, progress('load'));
  dispatchLater(xhr, progress('loadend'));
}

export function createNetState(): NetHookState {
  return { tokens: {}, templates: new Map(), lastReq: 0, asbd: '' };
}

export function installSeenBlocker(opts: {
  state: NetHookState;
  isAnon: () => boolean;
  onAsbd: (value: string) => void;
  onBlocked: () => void;
}): void {
  const { state, isAnon, onAsbd, onBlocked } = opts;

  function notifyAsbd(value: string): void {
    try {
      onAsbd(value);
    } catch {
    }
  }

  function notifyBlocked(): void {
    try {
      onBlocked();
    } catch {
    }
  }

  function rememberRequest(url: string, body: string, headers: Record<string, string>): void {
    try {
      for (const [k, v] of Object.entries(headers)) {
        if (/^x-asbd-id$/i.test(k) && /^\d{1,12}$/.test(v) && v !== state.asbd) {
          state.asbd = v;
          notifyAsbd(v);
        }
      }
      const p = new URLSearchParams(body);
      for (const k of SESSION_TOKEN_KEYS) {
        const v = p.get(k);
        if (v) state.tokens[k] = v;
      }
      const req = parseInt(p.get('__req') ?? '', 36);
      if (req > state.lastReq) state.lastReq = req;
      const name = p.get('fb_api_req_friendly_name') ?? '';
      if (name === IG_REEL_QUERY_NAME) state.templates.set(name, { url: url.split('?')[0], body, headers: { ...headers } });
    } catch {
    }
  }

  function shouldBlock(url: string, body: string, headers: () => Record<string, string>): boolean {
    if (isAnon() && isSeenRequest(url, body)) {
      notifyBlocked();
      return true;
    }
    if (/graphql/.test(url)) rememberRequest(url, body, headers());
    return false;
  }

  const XHR = XMLHttpRequest.prototype;
  const origOpen = XHR.open;
  const origSend = XHR.send;
  const origSetHeader = XHR.setRequestHeader;
  const xhrs = new WeakMap<XMLHttpRequest, { url: string; headers: Record<string, string> }>();

  replace(XHR, 'open', disguise({
    open(this: XMLHttpRequest, ...args: unknown[]) {
      try {
        xhrs.set(this, { url: String(args[1]), headers: {} });
      } catch {
      }
      return apply(origOpen, this, args);
    },
  }.open, origOpen));

  replace(XHR, 'setRequestHeader', disguise({
    setRequestHeader(this: XMLHttpRequest, ...args: unknown[]) {
      try {
        const st = xhrs.get(this);
        if (st) st.headers[String(args[0])] = String(args[1]);
      } catch {
      }
      return apply(origSetHeader, this, args);
    },
  }.setRequestHeader, origSetHeader));

  replace(XHR, 'send', disguise({
    send(this: XMLHttpRequest, ...args: unknown[]) {
      const st = xhrs.get(this);
      let block = false;
      try {
        if (st && IG_PATTERNS.apiPath.test(st.url)) block = shouldBlock(st.url, decodeBodyText(args[0]), () => st.headers);
      } catch {
        block = false;
      }
      if (block) {
        answerXhr(this, st!.url, FAKE_OK);
        return undefined;
      }
      return apply(origSend, this, args);
    },
  }.send, origSend));

  const origFetch = window.fetch;
  function hooked(self: unknown, args: unknown[], url: string, text: string): Promise<Response> {
    const [input, init] = args as [RequestInfo | URL, RequestInit | undefined];
    let block = false;
    try {
      block = shouldBlock(url, text, () => {
        try {
          return Object.fromEntries(new Headers(input instanceof Request ? input.headers : init?.headers));
        } catch {
          return {};
        }
      });
    } catch {
      return apply(origFetch, self, args) as Promise<Response>;
    }
    if (block) return Promise.resolve(answerFetch(url, FAKE_OK));
    return apply(origFetch, self, args) as Promise<Response>;
  }

  replace(window, 'fetch', disguise({
    fetch(this: unknown, ...args: unknown[]) {
      try {
        const [input, init] = args as [RequestInfo | URL, RequestInit | undefined];
        const url = input instanceof Request ? input.url : String(input);
        if (!IG_PATTERNS.apiPath.test(url)) return apply(origFetch, this, args);
        if (input instanceof Request && init?.body == null && input.body) {
          return input
            .clone()
            .text()
            .then((text) => hooked(this, args, url, text), () => apply(origFetch, this, args));
        }
        return hooked(this, args, url, decodeBodyText(init?.body));
      } catch {
        return apply(origFetch, this, args);
      }
    },
  }.fetch, origFetch));
}
