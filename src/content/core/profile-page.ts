import { IG_PATTERNS } from '@shared/config/instagram';

export function profileIdFromHtml(html: string): string | undefined {
  return html.match(IG_PATTERNS.profileIdHtml)?.[1];
}
