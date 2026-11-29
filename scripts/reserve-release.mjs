import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { latestRelease } from './sync-release-notes.mjs';

export function reserveRelease(directory, { push = false } = {}) {
  const git = (...args) => execFileSync('git', args, { cwd: directory, encoding: 'utf8' }).trim();
  const { version } = latestRelease(readFileSync(path.join(directory, 'CHANGELOG.md'), 'utf8'));
  const tag = `v${version}`;
  const tags = git('tag', '--list').split('\n').filter(value => /^v\d+\.\d+\.\d+$/.test(value));
  if (tags.includes(tag)) {
    if (git('rev-parse', `${tag}^{commit}`) !== git('rev-parse', 'HEAD')) {
      throw new Error(`${tag} already belongs to another commit. Add a new version to CHANGELOG.md.`);
    }
  } else {
    const compare = (left, right) => {
      const a = left.slice(1).split('.').map(Number);
      const b = right.slice(1).split('.').map(Number);
      return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
    };
    if (tags.some(existing => compare(existing, tag) >= 0)) {
      throw new Error(`${tag} must be newer than every existing stable tag.`);
    }
    git('tag', tag, 'HEAD');
  }
  if (push) git('push', 'origin', `refs/tags/${tag}`);
  return tag;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0] !== '--push') throw new Error('Usage: node scripts/reserve-release.mjs --push');
  console.log(reserveRelease(process.cwd(), { push: true }));
}
