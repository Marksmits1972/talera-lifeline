import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const files = {
  router: fileURLToPath(new URL('../xxory-test/src/clean-router-worker.js', import.meta.url)),
  v9Publish: fileURLToPath(new URL('../xxory-test/src/workblad-v9-timeline-publish.js', import.meta.url)),
  v9Handoff: fileURLToPath(new URL('../xxory-test/src/workblad-v9-timeline-handoff.js', import.meta.url)),
  nav: fileURLToPath(new URL('../xxory-test/src/workblad-universal-nav.js', import.meta.url)),
  live: fileURLToPath(new URL('../src/live-memory-integration.js', import.meta.url)),
  controls: fileURLToPath(new URL('../src/memory-presentation-controls.js', import.meta.url))
};

const source = Object.fromEntries(Object.entries(files).map(([key, path]) => [key, readFileSync(path, 'utf8')]));

for (const [name, path] of Object.entries(files)) {
  test('navigation source parses: ' + name, () => {
    const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout || name + ' syntax check failed');
  });
}

test('timeline memory editor and presentation controls use the same local tell route', () => {
  for (const script of [source.live, source.controls]) {
    assert.match(script, /TELL_ROUTE=UNIFIED_TIMELINE\?'\/tell':'\/'/);
  }
});
