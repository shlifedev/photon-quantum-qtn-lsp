import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('language configuration drift fails check without rewriting and sync repairs it', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qtn language assets '));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const write = async (relative, contents) => {
    const file = path.join(directory, relative);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, contents);
  };
  await write('scripts/sync-grammar.mjs', await fs.readFile(new URL('../sync-grammar.mjs', import.meta.url)));
  const grammarPaths = [
    'packages/shared/syntaxes/qtn.tmLanguage.json',
    'packages/vscode-extension/syntaxes/qtn.tmLanguage.json',
    'packages/jetbrains-plugin/src/main/resources/bundles/qtn.tmbundle/Syntaxes/qtn.tmLanguage.json',
    'packages/vs-extension/Grammars/qtn.tmLanguage.json',
  ];
  for (const file of grammarPaths) await write(file, '{"scopeName":"source.qtn"}\n');
  const source = '{"comments":{"lineComment":"//"}}\n';
  const configurations = ['packages/vscode-extension/language-configuration.json', 'packages/vs-extension/language-configuration.json'];
  await write('packages/shared/language-configuration.json', source);
  for (const file of configurations) await write(file, source);
  const run = (...args) => execFileSync(process.execPath, [path.join(directory, 'scripts/sync-grammar.mjs'), ...args], { stdio: 'pipe' });
  run('--check');
  for (const file of configurations) {
    await write(file, '{}\n');
    assert.throws(() => run('--check'), error => error.status === 1 && String(error.stderr).includes(file));
    assert.equal(await fs.readFile(path.join(directory, file), 'utf8'), '{}\n');
    run();
    assert.equal(await fs.readFile(path.join(directory, file), 'utf8'), source);
    run('--check');
  }
});
