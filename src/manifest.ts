import { defineManifest } from '@crxjs/vite-plugin';
import pkg from '../package.json' with { type: 'json' };
import { IG_HOST_PERMISSIONS, IG_PAGE_MATCHES } from './shared/config/instagram.ts';

export default defineManifest(() => ({
  manifest_version: 3,
  name: 'StoryVault',
  version: pkg.version,
  description: 'View and save Instagram stories anonymously using your logged-in session.',
  icons: {
    16: 'icons/16.png',
    32: 'icons/32.png',
    48: 'icons/48.png',
    128: 'icons/128.png',
  },
  action: {
    default_popup: 'src/popup/index.html',
    default_icon: {
      16: 'icons/16.png',
      32: 'icons/32.png',
    },
  },
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  permissions: ['downloads', 'storage', 'declarativeNetRequest'],
  host_permissions: [...IG_HOST_PERMISSIONS],
  content_scripts: [
    {
      matches: [...IG_PAGE_MATCHES],
      js: ['src/injected/index.ts'],
      run_at: 'document_start',
      world: 'MAIN',
    },
    {
      matches: [...IG_PAGE_MATCHES],
      js: ['src/content/index.ts'],
      run_at: 'document_start',
    },
  ],
  minimum_chrome_version: '111',
}));
