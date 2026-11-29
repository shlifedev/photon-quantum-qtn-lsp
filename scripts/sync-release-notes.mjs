import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { marked } from 'marked';

const root = fileURLToPath(new URL('../', import.meta.url));
const repository = 'https://github.com/shlifedev/photon-quantum-qtn-lsp';
const start = '<!-- release-notes:start -->';
const end = '<!-- release-notes:end -->';

export function latestRelease(changelog) {
  changelog = changelog.replace(/\r\n/g, '\n');
  const heading = /^## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})$/m.exec(changelog);
  if (!heading || changelog.slice(0, heading.index).includes('\n## ')) {
    throw new Error('CHANGELOG.md must start with a release headed ## [X.Y.Z] - YYYY-MM-DD');
  }
  const remaining = changelog.slice(heading.index + heading[0].length);
  const body = remaining.split(/^## /m)[0].trim();
  if (!body || !/^- \S/m.test(body)) throw new Error('The latest release needs user-facing change entries');
  return { version: heading[1], date: heading[2], markdown: `${heading[0]}\n\n${body}\n` };
}

function replaceOnce(source, pattern, replacement, file) {
  if ([...source.matchAll(new RegExp(pattern.source, 'g'))].length !== 1) {
    throw new Error(`Expected one release-notes section in ${file}`);
  }
  return source.replace(pattern, () => replacement);
}

export async function syncReleaseNotes(directory = root, { check = false } = {}) {
  const changelog = (await readFile(path.join(directory, 'CHANGELOG.md'), 'utf8')).replace(/\r\n/g, '\n');
  const release = latestRelease(changelog);
  const history = `[Full changelog](${repository}/blob/main/CHANGELOG.md)`;
  const markdown = `${release.markdown}\n${history}\n`;
  const html = marked.parse(markdown, { async: false }).trim();
  if (html.includes(']]>')) throw new Error('Release notes must not close an XML CDATA section');
  const outputs = new Map([['packages/vscode-extension/CHANGELOG.md', changelog]]);
  for (const file of ['packages/vscode-extension/README.md', 'packages/vs-extension/overview.md']) {
    const source = await readFile(path.join(directory, file), 'utf8');
    outputs.set(file, replaceOnce(source, /<!-- release-notes:start -->[\s\S]*?<!-- release-notes:end -->/,
      `${start}\n${markdown}${end}`, file));
  }
  const plugin = 'packages/jetbrains-plugin/src/main/resources/META-INF/plugin.xml';
  outputs.set(plugin, replaceOnce(await readFile(path.join(directory, plugin), 'utf8'),
    /<change-notes>[\s\S]*?<\/change-notes>/, `<change-notes><![CDATA[\n${html}\n    ]]></change-notes>`, plugin));
  for (const file of ['packages/vs-extension/source.extension.vsixmanifest', 'packages/vs-extension/extension.vsixmanifest']) {
    outputs.set(file, replaceOnce(await readFile(path.join(directory, file), 'utf8'),
      /<ReleaseNotes>[\s\S]*?<\/ReleaseNotes>/,
      `<ReleaseNotes>${repository}/blob/v${release.version}/CHANGELOG.md</ReleaseNotes>`, file));
  }
  const stale = [];
  for (const [file, content] of outputs) {
    const existing = await readFile(path.join(directory, file), 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (existing?.replace(/\r\n/g, '\n') === content.replace(/\r\n/g, '\n')) continue;
    if (check) stale.push(file);
    else await writeFile(path.join(directory, file), content);
  }
  if (stale.length) throw new Error(`Stale release notes: ${stale.join(', ')}. Run npm run sync-release-notes`);
  return release;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.some(arg => !['--check', '--version', '--notes'].includes(arg))) {
    throw new Error('Usage: node scripts/sync-release-notes.mjs [--check|--version|--notes]');
  }
  if (args[0] === '--version' || args[0] === '--notes') {
    const release = latestRelease(await readFile(path.join(root, 'CHANGELOG.md'), 'utf8'));
    process.stdout.write(args[0] === '--version' ? `${release.version}\n` : release.markdown);
  } else {
    await syncReleaseNotes(root, { check: args[0] === '--check' });
  }
}
