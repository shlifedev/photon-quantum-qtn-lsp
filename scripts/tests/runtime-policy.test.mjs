import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { manifest, platformsFor } from '../prepare-node-runtime.mjs';

test('every bundled Rider platform has a launcher target and native CI runner', async () => {
  const platforms = Object.keys(manifest.artifacts).sort();
  const launcher = await readFile(new URL('../../packages/jetbrains-plugin/src/main/kotlin/com/qtn/plugin/QtnBundledRuntime.kt', import.meta.url), 'utf8');
  const allowed = /require\(platform in setOf\(([^)]+)\)\)/.exec(launcher);
  assert.ok(allowed, 'Locate the Rider runtime allowlist before comparing it with the manifest');
  const launcherPlatforms = [...allowed[1].matchAll(/"([^"]+)"/g)].map(match => match[1]).sort();
  assert.deepEqual(launcherPlatforms, platforms, 'Update the Rider launcher when bundled runtime platforms change');

  const workflow = await readFile(new URL('../../.github/workflows/build.yml', import.meta.url), 'utf8');
  const verification = workflow.split(/\r?\n  verify-packages:\r?\n/)[1]?.split(/\r?\n  [\w-]+:/)[0];
  assert.ok(verification, 'Locate the native package verification job');
  const testedPlatforms = [...verification.matchAll(/^\s+platform: ([\w-]+)\s*$/gm)].map(match => match[1]).sort();
  assert.deepEqual(testedPlatforms, platforms, 'Every bundled runtime must be exercised by a native CI runner');
  assert.deepEqual(platformsFor('vs'), ['win-x64'], 'Visual Studio 2022 packages support Windows x64');
});
