import { describe, expect, it } from 'vitest';
import { SymbolKind } from 'vscode-languageserver';
import { handleCompletion } from '../completion.js';
import { handleDefinition } from '../definition.js';
import { handleHover } from '../hover.js';
import { parse } from '../parser.js';
import { handleSemanticTokensFull, tokenTypes } from '../semantic-tokens.js';
import { handleDocumentSymbol } from '../symbols.js';
import { pos, setupDocument } from './helpers.js';

const URI = 'test://signal-ref.qtn';

describe('signal ref parameters', () => {
  it('separates the passing mode from the parameter type and name', () => {
    const document = parse('signal Ordinary(ref FP value, FP plain, ref list<FP> items, ref Game.Data data);', URI);

    expect(document.parseErrors).toEqual([]);
    expect(document.definitions).toMatchObject([{
      kind: 'signal',
      parameters: [
        {
          name: 'value', passingMode: 'ref',
          typeRef: { name: 'FP', nameRange: { start: { character: 20 }, end: { character: 22 } } },
          range: { start: { character: 16 }, end: { character: 28 } },
        },
        { name: 'plain', typeRef: { name: 'FP' } },
        { name: 'items', passingMode: 'ref', typeRef: { name: 'list', genericArgs: [{ name: 'FP' }] } },
        { name: 'data', passingMode: 'ref', typeRef: { name: 'Game.Data' } },
      ],
    }]);
    const [signal] = document.definitions;
    expect(signal.kind === 'signal' && signal.parameters[1]).not.toHaveProperty('passingMode');
  });

  it('keeps ref usable as a parameter name and an escaped type name', () => {
    const document = parse('signal Use(FP ref, @ref value);', URI);
    expect(document.parseErrors).toEqual([]);
    expect(document.definitions).toMatchObject([
      { parameters: [{ name: 'ref', typeRef: { name: 'FP' } }, { name: 'value', typeRef: { name: '@ref' } }] },
    ]);
    expect(JSON.stringify(document.definitions)).not.toContain('passingMode');
  });

  it('reports ref in a struct signal without losing the parameter', () => {
    const document = parse('signal struct OnHit(ref FP value);', URI);
    expect(document.parseErrors).toHaveLength(1);
    expect(document.definitions).toMatchObject([
      { structArgs: true, parameters: [{ name: 'value', typeRef: { name: 'FP' } }] },
    ]);
  });

  it.each(['signal Broken(ref', 'signal Broken(ref FP', 'signal Broken(FP ok, ref', 'signal Broken(ref)'])(
    'preserves the next declaration after %s', source => {
      const document = parse(`${source}\nstruct Next { FP Value; }`, URI);
      expect(document.definitions).toMatchObject([
        { kind: 'signal', name: 'Broken' }, { kind: 'struct', name: 'Next', fields: [{ name: 'Value' }] },
      ]);
    });

  it('shows ref in signal details and parameter symbols', () => {
    const { uri, projectModel } = setupDocument('signal Ordinary(ref FP value, FP plain);');
    const signal = projectModel.getSymbolTable().lookup('Ordinary');
    expect(signal?.detail).toBe('signal(ref FP, FP)');
    expect(signal?.children.map(child => child.detail)).toEqual(['value: ref FP', 'plain: FP']);
    expect(handleDocumentSymbol({ textDocument: { uri } }, projectModel)).toMatchObject([{
      detail: '(ref FP value, FP plain)',
      children: [{ name: 'value', kind: SymbolKind.Variable, detail: 'ref FP' }, { name: 'plain', detail: 'FP' }],
    }]);
  });

  it('completes, hovers, navigates, and colors the referenced type', () => {
    const source = 'struct Damage { FP Amount; }\nsignal OnHit(ref Damage value);';
    const { uri, projectModel, documents } = setupDocument(source);
    const at = (character: number) => ({ textDocument: { uri }, position: pos(1, character) });

    expect(handleCompletion(at(17), projectModel, documents).map(item => item.label)).toContain('Damage');
    expect(JSON.stringify(handleHover(at(18), projectModel, documents))).toContain('struct');
    expect(handleDefinition(at(18), projectModel, documents)).toMatchObject({ range: { start: { line: 0 } } });
    expect(handleDefinition(at(25), projectModel, documents)).toBeNull();
    expect(handleSemanticTokensFull({ textDocument: { uri } }, projectModel).data)
      .toEqual([1, 17, 6, tokenTypes.indexOf('struct'), 0]);
  });
});
