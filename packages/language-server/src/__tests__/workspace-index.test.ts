import { describe, expect, it } from 'vitest';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { shouldSkipDirectory, isWorkspaceSource } from '../workspace-index.js';

describe('workspace indexing helpers', () => {
  it('skips generated and auxiliary directories', () => {
    expect(shouldSkipDirectory('.git')).toBe(true);
    expect(shouldSkipDirectory('node_modules')).toBe(true);
    expect(shouldSkipDirectory('dist')).toBe(true);
    expect(shouldSkipDirectory('out')).toBe(true);
    expect(shouldSkipDirectory('build')).toBe(true);
    expect(shouldSkipDirectory('.worktrees')).toBe(true);
  });

  it('skips Unity and IDE artifact directories regardless of casing', () => {
    expect(shouldSkipDirectory('Library')).toBe(true);
    expect(shouldSkipDirectory('Temp')).toBe(true);
    expect(shouldSkipDirectory('Logs')).toBe(true);
    expect(shouldSkipDirectory('obj')).toBe(true);
    expect(shouldSkipDirectory('bin')).toBe(true);
    expect(shouldSkipDirectory('Builds')).toBe(true);
    expect(shouldSkipDirectory('.idea')).toBe(true);
    expect(shouldSkipDirectory('.vs')).toBe(true);
    expect(shouldSkipDirectory('Build')).toBe(true);
  });

  it('does not skip ordinary source directories', () => {
    expect(shouldSkipDirectory('src')).toBe(false);
    expect(shouldSkipDirectory('shared')).toBe(false);
    expect(shouldSkipDirectory('Gameplay')).toBe(false);
  });
});


describe('Workspace source membership', () => {
  const root = path.resolve('/workspace/game');
  const uri = (...parts: string[]) => pathToFileURL(path.join(root, ...parts)).href;

  it('excludes generated files without excluding normal source files', () => {
    expect(isWorkspaceSource(uri('Library', 'generated.qtn'), [root])).toBe(false);
    expect(isWorkspaceSource(uri('Assets', 'Temp', 'copy.qtn'), [root])).toBe(false);
    expect(isWorkspaceSource(uri('Assets', 'player.qtn'), [root])).toBe(true);
    expect(isWorkspaceSource(uri('Assets', 'Library.qtn'), [root])).toBe(true);
  });

  it('does not confuse a sibling path with a containing workspace root', () => {
    expect(isWorkspaceSource(uri('..', 'game-other', 'Library', 'copy.qtn'), [root])).toBe(false);
  });

  it('ignores excluded directory names above the workspace root', () => {
    const nestedRoot = path.join(root, 'Temp', 'project');
    expect(isWorkspaceSource(pathToFileURL(path.join(nestedRoot, 'player.qtn')).href, [nestedRoot])).toBe(true);
  });

  it('honors an explicitly added nested root', () => {
    expect(isWorkspaceSource(uri('Library', 'player.qtn'), [root, path.join(root, 'Library')])).toBe(true);
  });

  it('handles non-file URIs and empty workspace roots', () => {
    expect(isWorkspaceSource('untitled:scratch.qtn', [root])).toBe(false);
    expect(isWorkspaceSource(uri('Library', 'copy.qtn'), [])).toBe(false);
  });
});
