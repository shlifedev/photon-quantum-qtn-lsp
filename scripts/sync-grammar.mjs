import { readFile, writeFile } from 'node:fs/promises';

const assets = [
  {
    source: '../packages/shared/syntaxes/qtn.tmLanguage.json',
    destinations: [
      '../packages/vscode-extension/syntaxes/qtn.tmLanguage.json',
      '../packages/jetbrains-plugin/src/main/resources/bundles/qtn.tmbundle/Syntaxes/qtn.tmLanguage.json',
      '../packages/vs-extension/Grammars/qtn.tmLanguage.json',
    ],
  },
  {
    source: '../packages/shared/language-configuration.json',
    destinations: [
      '../packages/vscode-extension/language-configuration.json',
      '../packages/vs-extension/language-configuration.json',
    ],
  },
];
const check = process.argv.includes('--check');
for (const { source, destinations } of assets) {
  const content = await readFile(new URL(source, import.meta.url));
  for (const destination of destinations) {
    const file = new URL(destination, import.meta.url);
    if (check) {
      const copy = await readFile(file).catch(() => null);
      if (!copy?.equals(content)) {
        console.error(`${destination} is out of sync; run npm run sync-grammar`);
        process.exitCode = 1;
      }
    } else {
      await writeFile(file, content);
    }
  }
}
