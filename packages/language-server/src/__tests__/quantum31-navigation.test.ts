import { describe, expect, it } from 'vitest';
import { handleDefinition } from '../definition.js';
import { handleHover } from '../hover.js';
import { handleSemanticTokensFull, tokenTypes } from '../semantic-tokens.js';
import { setupDocument } from './helpers.js';

describe('Quantum 3.1 navigation', () => {
  it('resolves and colors struct-signal parameter types', () => {
    const { uri, projectModel, documents } = setupDocument('internal struct Damage { FP Amount; }\nsignal struct OnDamage(Damage value);');
    const params = { textDocument: { uri }, position: { line: 1, character: 24 } };
    expect(handleDefinition(params, projectModel, documents)).toEqual({
      uri, range: { start: { line: 0, character: 16 }, end: { line: 0, character: 22 } },
    });
    expect(handleSemanticTokensFull({ textDocument: { uri } }, projectModel).data).toEqual([
      1, 23, 6, tokenTypes.indexOf('struct'), 0,
    ]);
    const hover = handleHover({ textDocument: { uri }, position: { line: 1, character: 16 } }, projectModel, documents);
    expect(JSON.stringify(hover)).toContain('signal struct(Damage)');
  });

  it('keeps both branch declarations navigable without build defines', () => {
    const { uri, projectModel, documents } = setupDocument('#ifdef FEATURE\ninternal struct Mode { FP A; }\n#else\ninternal struct Mode { FP B; }\n#endif\ntable component State { Mode Value; }');
    expect(handleDefinition({ textDocument: { uri }, position: { line: 5, character: 25 } }, projectModel, documents)).toEqual([
      { uri, range: { start: { line: 1, character: 16 }, end: { line: 1, character: 20 } } },
      { uri, range: { start: { line: 3, character: 16 }, end: { line: 3, character: 20 } } },
    ]);
  });
});

describe('Contextual keyword hover', () => {
  it.each(['internal', 'public', 'private', 'table'])('keeps user type hover for legacy %s names', name => {
    const source = `struct ${name} { FP Value; }\ncomponent Holder { ${name} Member; }`;
    const { uri, projectModel, documents } = setupDocument(source);
    const hover = handleHover({ textDocument: { uri }, position: { line: 1, character: 20 } }, projectModel, documents);
    expect(JSON.stringify(hover)).toContain('struct');
    expect(JSON.stringify(hover)).not.toContain('(modifier)');
  });

  it('still documents an access modifier when a type has the same name', () => {
    const { uri, projectModel, documents } = setupDocument('struct internal { FP Value; }\ninternal component Holder { internal FP Amount; }');
    const hover = handleHover({ textDocument: { uri }, position: { line: 1, character: 2 } }, projectModel, documents);
    expect(JSON.stringify(hover)).toContain('(modifier)');
  });
});
