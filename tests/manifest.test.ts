import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const manifest = JSON.parse(
  readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'),
);

describe('the web app manifest', () => {
  it('gives the installed app an identity inside its own folder', () => {
    const at = 'https://example.test/classroom-points/manifest.webmanifest';
    const start = new URL(manifest.start_url, at);
    // As browsers do it: "id" is resolved against the origin of start_url, not the manifest's
    // folder, and defaults to start_url when it is left out.
    const id = manifest.id ? new URL(manifest.id, start.origin) : start;
    expect(id.href).toBe('https://example.test/classroom-points/');
  });
});
