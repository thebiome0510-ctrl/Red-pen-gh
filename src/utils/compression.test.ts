import assert from 'node:assert/strict';
import test from 'node:test';
import { COMPRESSION_WORKER_SOURCE } from './compression.ts';

test('COMPRESSION_WORKER_SOURCE is valid executable JavaScript for Web Worker instantiation', () => {
  assert.doesNotThrow(() => {
    // Parse-only check verifying worker script has no syntax errors
    new Function(COMPRESSION_WORKER_SOURCE);
  });
  assert.match(COMPRESSION_WORKER_SOURCE, /createImageBitmap/);
  assert.match(COMPRESSION_WORKER_SOURCE, /OffscreenCanvas/);
  assert.match(COMPRESSION_WORKER_SOURCE, /self\.onmessage/);
});
