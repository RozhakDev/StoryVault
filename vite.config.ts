import { fileURLToPath, URL } from 'node:url';
import { crx } from '@crxjs/vite-plugin';
import { defineConfig } from 'vitest/config';
import manifest from './src/manifest.ts';

const ANSI = /\x1b\[[0-9;]*m/g;
const NOISE = /`?inlineDynamicImports`? option is ignored because `?codeSplitting: false`? is set/;
type Out = { write: (chunk: unknown, ...rest: unknown[]) => boolean };
const { stdout, stderr } = (globalThis as unknown as { process: { stdout: Out; stderr: Out } }).process;
for (const stream of [stdout, stderr]) {
  const write = stream.write.bind(stream);
  stream.write = (chunk, ...rest) => (NOISE.test(String(chunk).replace(ANSI, '')) ? true : write(chunk, ...rest));
}

export default defineConfig(() => ({
  plugins: [
    crx({
      manifest,
      browser: 'chrome',
      contentScripts: { standaloneFiles: ['src/injected/index.ts', 'src/content/index.ts'] },
    }),
  ],
  resolve: {
    alias: {
      '@shared': fileURLToPath(new URL('./src/shared', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    target: 'chrome120',
    cssTarget: 'chrome123',
  },
  server: { port: 5173, strictPort: true, hmr: { port: 5173 } },
  test: { include: ['tests/**/*.test.ts'] },
}));
