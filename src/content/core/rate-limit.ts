import { IG_PATTERNS } from '@shared/config/instagram';

export type FailBody = { message?: unknown; spam?: unknown; feedback_title?: unknown };

export function isRateLimited(body: FailBody | null | undefined): boolean {
  if (!body) return false;
  if (body.spam === true) return true;
  const msg = typeof body.message === 'string' ? body.message : '';
  return /^(feedback_required|checkpoint_required|challenge_required)$/i.test(msg.trim()) || /please wait a few minutes/i.test(msg);
}

export function isChallengeUrl(url: string): boolean {
  try {
    return IG_PATTERNS.challengePath.test(new URL(url).pathname);
  } catch {
    return false;
  }
}
