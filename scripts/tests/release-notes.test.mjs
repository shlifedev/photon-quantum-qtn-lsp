import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { latestRelease, syncReleaseNotes } from '../sync-release-notes.mjs';

const entry = '## [2.3.4] - 2026-11-29\n\n### Fixed\n\n- Preserve `list<T>` & user names.\n';
const source = `# Changelog\n\n${entry}\n## [2.3.3] - 2026-11-28\n\n- Earlier fix.\n`;
const targets = [
  'packages/vscode-extension/CHANGELOG.md',
  'packages/vscode-extension/README.md',
  'packages/vs-extension/overview.md',
  'packages/jetbrains-plugin/src/main/resources/META-INF/plugin.xml',
  'packages/vs-extension/source.extension.vsixmanifest',
  'packages/vs-extension/extension.vsixmanifest',
];

async function fixture(run) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'qtn release 한글 '));
  try {
    await writeFile(path.join(directory, 'CHANGELOG.md'), source);
    for (const file of targets) {
      const target = path.join(directory, file);
      await mkdir(path.dirname(target), { recursive: true });
      const content = file.endsWith('.vsixmanifest') ? '<Metadata><ReleaseNotes>old</ReleaseNotes></Metadata>' :
        file.endsWith('plugin.xml') ? '<idea-plugin><change-notes><![CDATA[old]]></change-notes></idea-plugin>' :
        'Before\n<!-- release-notes:start -->old<!-- release-notes:end -->\nAfter\n';
      await writeFile(target, content);
    }
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('release version and notes come from the latest entry without older history', () => {
  assert.deepEqual(latestRelease(source), { version: '2.3.4', date: '2026-11-29', markdown: entry });
  assert.deepEqual(latestRelease(source.replaceAll('\n', '\r\n')), latestRelease(source));
  for (const invalid of ['# Changelog', source.replace('[2.3.4]', '[Unreleased]'), '## [2.3.4] - 2026-11-29\n']) {
    assert.throws(() => latestRelease(invalid));
  }
});

test('marketplaces receive current notes, escaped HTML, and an immutable release link', () => fixture(async directory => {
  await syncReleaseNotes(directory);
  const contents = await Promise.all(targets.map(file => readFile(path.join(directory, file), 'utf8')));
  assert.equal(contents[0], source);
  for (const markdown of contents.slice(1, 3)) {
    assert.match(markdown, /^Before\n/);
    assert.match(markdown, /\nAfter\n$/);
    assert.ok(markdown.includes(entry));
    assert.ok(!markdown.includes('Earlier fix'));
  }
  assert.match(contents[3], /<code>list&lt;T&gt;<\/code> &amp; user names/);
  assert.ok(!contents[3].includes('Earlier fix'));
  for (const manifest of contents.slice(4)) assert.match(manifest, /blob\/v2\.3\.4\/CHANGELOG\.md/);
  await syncReleaseNotes(directory, { check: true });
  await syncReleaseNotes(directory);
  assert.deepEqual(await Promise.all(targets.map(file => readFile(path.join(directory, file), 'utf8'))), contents);
}));

test('check detects each stale marketplace section without modifying it', () => fixture(async directory => {
  await syncReleaseNotes(directory);
  for (const file of targets) {
    const target = path.join(directory, file);
    const original = await readFile(target, 'utf8');
    const stale = original.replaceAll('2.3.4', '0.0.0');
    await writeFile(target, stale);
    await assert.rejects(syncReleaseNotes(directory, { check: true }), error => error.message.includes(file));
    assert.equal(await readFile(target, 'utf8'), stale);
    await writeFile(target, original);
  }
}));

test('missing or duplicated section markers fail rather than silently dropping notes', () => fixture(async directory => {
  const file = path.join(directory, targets[1]);
  const original = await readFile(file, 'utf8');
  for (const malformed of ['No markers', original + original]) {
    await writeFile(file, malformed);
    await assert.rejects(syncReleaseNotes(directory), /Expected one release-notes section/);
  }
}));
