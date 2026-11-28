// Tests for the hover handler across its lookup tiers:
// keyword → builtin type → attribute → user-defined symbol.

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, it, expect } from 'vitest';
import { handleHover } from '../hover.js';
import { setupDocument, pos } from './helpers.js';

function hoverText(source: string, line: number, character: number): string | null {
  const { projectModel, documents, uri } = setupDocument(source);
  const hover = handleHover(
    { textDocument: { uri }, position: pos(line, character) },
    projectModel,
    documents,
  );
  if (!hover) return null;
  return (hover.contents as { value: string }).value;
}

describe('Hover handler', () => {
  it('describes a declaration keyword', () => {
    const value = hoverText('component Player {}', 0, 3);
    expect(value).toContain('component');
  });

  it('describes a builtin type', () => {
    const value = hoverText('component P {\n  FP X;\n}', 1, 3);
    expect(value).toContain('FP');
  });

  it('describes an attribute', () => {
    const value = hoverText('[Header("x")]\ncomponent P {}', 0, 3);
    expect(value).toContain('Header');
  });

  it('describes a user-defined type with its declaration site', () => {
    const source = `enum Weapon { Sword }
component P {
  Weapon W;
}`;
    const value = hoverText(source, 2, 4);
    expect(value).not.toBeNull();
    // User-defined hover resolves to the symbol and cites its source file.
    expect(value).toContain('test.qtn');
  });

  it('resolves a nullable user-defined type to its declaration site', () => {
    const source = `struct Stats { }
component P {
  Stats? S;
}`;
    // Cursor on 'Stats' in the nullable field type.
    const value = hoverText(source, 2, 4);
    expect(value).not.toBeNull();
    // Keeping the original name (not 'NullableStats') lets the lookup resolve.
    expect(value).toContain('test.qtn');
  });

  it('returns null when the cursor is not on an identifier', () => {
    // Leading blank line: offset 0 sits on a newline, no identifier to resolve.
    expect(hoverText('\ncomponent P {}', 0, 0)).toBeNull();
  });
});

describe('Hover lexical context', () => {
  it.each(['// FP', '/* FP */', '[Tooltip("FP")]'])('ignores %s', text => {
    expect(hoverText(text, 0, text.indexOf('FP') + 1)).toBeNull();
  });
});

it('shows the qualified imported type when a local type has the same last segment', () => {
  const source = 'struct Stats {}\nimport Game.Stats;\ncomponent P { Game. /* namespace */\n  Stats Value; }';
  expect(hoverText(source, 3, 4)).toContain('import type');
});

it('shows the readable file name for an encoded file URI', () => {
  const source = 'struct Stats {}';
  const file = pathToFileURL(resolve('플레이어 Stats.qtn')).href;
  const { projectModel, documents, uri } = setupDocument(source, file);
  const hover = handleHover({ textDocument: { uri }, position: pos(0, 8) }, projectModel, documents);
  expect(hover?.contents).toMatchObject({ value: expect.stringContaining('플레이어 Stats.qtn') });
});
