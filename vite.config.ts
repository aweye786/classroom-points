import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** The path the site is served from. Change this if you rename the repository. */
const BASE = '/classroom-points/';

/**
 * A Content Security Policy for the built page. `connect-src 'none'` means the
 * browser itself blocks the page from sending data anywhere. It is left out in
 * development, where Vite needs a live connection to reload the page.
 */
function contentSecurityPolicy(): Plugin {
  const policy = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "connect-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      },
    ],
  };
}

function filesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((item) =>
    item.isDirectory() ? filesUnder(join(directory, item.name)) : [join(directory, item.name)],
  );
}

/** Writes sw.js after the build, listing every built file so it can be cached. */
function serviceWorker(): Plugin {
  let outDir = '';
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const template = readFileSync(new URL('./src/sw/sw.js', import.meta.url), 'utf8');
      const files = filesUnder(outDir)
        .map((file) => relative(outDir, file).replaceAll('\\', '/'))
        .filter((file) => file !== 'sw.js')
        .sort();
      const hash = createHash('sha256').update(template);
      for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)));
      const list = ['./', ...files.map((file) => `./${file}`)];
      const source = template
        .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
        .replace('__FILES__', JSON.stringify(list, null, 2));
      writeFileSync(join(outDir, 'sw.js'), source);
    },
  };
}

export default defineConfig({
  base: BASE,
  plugins: [contentSecurityPolicy(), serviceWorker()],
  // The preload helper uses fetch(), which the policy above would block.
  build: { modulePreload: { polyfill: false } },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
