import { describe, expect, it } from 'vitest';
import { parse } from '../parser.js';
import { handleDocumentSymbol } from '../symbols.js';
import { setupDocument } from './helpers.js';

describe('Incomplete numeric syntax', () => {
  it.each([
    {
      source: '#define COUNT',
      definition: { kind: 'define', name: 'COUNT', value: null },
      symbol: { name: 'COUNT', detail: '#define' },
      indexed: { detail: '#define COUNT' },
    },
    {
      source: 'struct Values { array<FP>[] Items; }',
      definition: { kind: 'struct', fields: [{ typeRef: { arraySize: null } }] },
      symbol: { name: 'Values', children: [{ name: 'Items', detail: 'array<FP>[]' }] },
      indexed: { children: [{ name: 'Items', detail: 'Items: array<FP>[]' }] },
    },
    {
      source: 'enum Mode { Ready = }',
      definition: { kind: 'enum', enumMembers: [{ name: 'Ready', value: null }] },
      symbol: { name: 'Mode', children: [{ name: 'Ready', detail: '=' }] },
      indexed: { children: [{ name: 'Ready', detail: 'Ready =' }] },
    },
    {
      source: 'import struct External();',
      definition: { kind: 'import', name: 'External', size: null },
      symbol: { name: 'External', detail: 'import struct' },
      indexed: { detail: 'import struct ()' },
    },
  ])('retains missing numeric syntax and the next declaration: $source', ({ source, definition, symbol, indexed }) => {
    const text = `${source}\nstruct Next { FP Value; }`;
    const parsed = parse(text, 'test://incomplete-number.qtn');

    expect(parsed.parseErrors.length).toBeGreaterThan(0);
    expect(parsed.definitions[0]).toMatchObject(definition);
    expect(parsed.definitions[1]).toMatchObject({ kind: 'struct', name: 'Next', fields: [{ name: 'Value' }] });

    const { projectModel, uri } = setupDocument(text);
    expect(handleDocumentSymbol({ textDocument: { uri } }, projectModel)[0]).toMatchObject(symbol);
    expect(projectModel.getSymbolTable().lookup(symbol.name)).toMatchObject(indexed);
  });

  it('keeps absent numeric clauses distinct from zero values', () => {
    const parsed = parse(`#define ZERO 0
struct Values { FP Plain; array<FP>[0] Empty; }
enum Mode { Implicit, Zero = 0 }
import struct Unspecified;
import struct Empty(0);`, 'test://numeric-zero.qtn');

    expect(parsed.parseErrors).toEqual([]);
    expect(parsed.definitions).toMatchObject([
      { kind: 'define', value: 0 },
      { kind: 'struct', fields: [{ typeRef: { arraySize: undefined } }, { typeRef: { arraySize: 0 } }] },
      { kind: 'enum', enumMembers: [{ value: undefined }, { value: 0 }] },
      { kind: 'import', size: undefined },
      { kind: 'import', size: 0 },
    ]);
  });
});
