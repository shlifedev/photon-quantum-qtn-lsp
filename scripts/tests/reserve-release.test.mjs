import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { reserveRelease } from '../reserve-release.mjs';

test('release tags permit retries for the same commit and reject version reuse or rollback', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'qtn release tags '));
  const git = (...args) => execFileSync('git', args, { cwd: directory, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const notes = version => writeFileSync(path.join(directory, 'CHANGELOG.md'), `# Changelog\n\n## [${version}] - 2026-11-29\n\n- User-visible change.\n`);
  try {
    git('init');
    git('config', 'user.name', 'Release test');
    git('config', 'user.email', 'release-test@example.invalid');
    git('config', 'commit.gpgsign', 'false');
    git('config', 'tag.gpgsign', 'false');
    notes('1.1.34');
    git('add', '.');
    git('commit', '-m', 'fixture');
    git('tag', 'v1.1.32');
    assert.equal(reserveRelease(directory), 'v1.1.34');
    assert.equal(git('rev-parse', 'v1.1.34'), git('rev-parse', 'HEAD'));
    assert.equal(reserveRelease(directory), 'v1.1.34');
    git('commit', '--allow-empty', '-m', 'different source');
    assert.throws(() => reserveRelease(directory), /already belongs to another commit/);
    notes('1.1.33');
    assert.throws(() => reserveRelease(directory), /must be newer/);
    notes('1.1.35');
    git('add', '.');
    git('commit', '-m', 'new release');
    assert.equal(reserveRelease(directory), 'v1.1.35');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
