import { LIMITS } from '../config/constants';

export interface RelaySource {
  get(id: string): Record<string, unknown> | null | undefined;
  getRecordIDs(): string[];
}

const fieldName = (key: string) => key.replace(/[({].*$/, '');

export function denormalize(src: RelaySource, value: unknown, depth: number = LIMITS.relayMaxDepth, path = new Set<string>()): unknown {
  if (typeof value === 'function') return undefined;
  if (value == null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => denormalize(src, v, depth, path));
  const o = value as Record<string, unknown>;
  const link = (id: unknown) => {
    if (typeof id !== 'string' || depth <= 0 || path.has(id)) return null;
    const rec = src.get(id);
    if (!rec) return null;
    path.add(id);
    const out = denormalize(src, rec, depth - 1, path);
    path.delete(id);
    return out;
  };
  if ('__ref' in o) return link(o.__ref);
  if (Array.isArray(o.__refs)) return o.__refs.map(link);
  const self = typeof o.__id === 'string' && !path.has(o.__id) ? o.__id : undefined;
  if (self) path.add(self);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (k === '__id' || k === '__typename') continue;
    const name = fieldName(k);
    if (name !== k && name in o) continue;
    const d = denormalize(src, v, depth, path);
    if (d !== undefined) out[name] = d;
  }
  if (self) path.delete(self);
  return out;
}

function find(src: RelaySource, match: (r: Record<string, unknown>) => boolean): Record<string, unknown> | undefined {
  for (const id of src.getRecordIDs()) {
    const r = src.get(id);
    if (r && match(r)) return r;
  }
  return undefined;
}

const STORY_MEDIA_FIELDS = ['pk', 'id', 'media_type', 'taken_at', 'video_duration', 'image_versions2', 'video_versions'] as const;

function field(rec: Record<string, unknown>, name: string): unknown {
  if (name in rec) return rec[name];
  const key = Object.keys(rec).find((k) => fieldName(k) === name);
  return key === undefined ? undefined : rec[key];
}

const linked = (src: RelaySource, v: unknown): Record<string, unknown>[] => {
  const ids = v && typeof v === 'object' ? ((v as { __refs?: unknown }).__refs ?? (v as { __ref?: unknown }).__ref) : undefined;
  return [ids]
    .flat()
    .map((id) => (typeof id === 'string' ? src.get(id) : undefined))
    .filter((r): r is Record<string, unknown> => !!r);
};

function pickStoryMedia(src: RelaySource, rec: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const name of STORY_MEDIA_FIELDS) {
    const v = field(rec, name);
    if (v !== undefined) out[name] = denormalize(src, v, LIMITS.relayMediaDepth);
  }
  for (const name of ['user', 'owner']) {
    const u = linked(src, field(rec, name))[0];
    if (u) out[name] = { username: u.username, pk: u.pk };
  }
  return out;
}

export function findReel(src: RelaySource, reelId: string): { items: Record<string, unknown>[]; user?: { username?: string } } | null {
  const r = find(src, (r) => String(r.id) === reelId && !!field(r, 'items') && typeof field(r, 'items') === 'object');
  if (!r) return null;
  const items = linked(src, field(r, 'items')).map((m) => pickStoryMedia(src, m));
  const owner = linked(src, field(r, 'user'))[0];
  return items.length ? { items, user: owner ? { username: owner.username as string | undefined } : undefined } : null;
}

export interface KnownUser {
  id: string;
}

export function findUser(src: RelaySource, username: string): KnownUser | null {
  const lower = username.toLowerCase();
  for (const id of src.getRecordIDs()) {
    const r = src.get(id);
    if (!r || typeof r.username !== 'string' || r.username.toLowerCase() !== lower) continue;
    const rawId = r.pk ?? r.id;
    if (rawId != null && /^\d+$/.test(String(rawId))) return { id: String(rawId) };
  }
  return null;
}
