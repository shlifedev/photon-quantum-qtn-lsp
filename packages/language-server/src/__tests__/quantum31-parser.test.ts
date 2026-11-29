import { describe, expect, it } from 'vitest';
import { parse } from '../parser.js';
import { handleDocumentSymbol } from '../symbols.js';
import { setupDocument } from './helpers.js';

const URI = 'test://quantum-31.qtn';

describe('Quantum 3.1 parser', () => {
  it('keeps table components and access-modified definitions in the outline', () => {
    const source = `internal table component Health {
  public FP Value;
  private FP RegenTimer;
  internal FP NextRegen;
}
internal struct State { public Health Current; }
public enum Mode { Ready }`;
    const result = parse(source, URI);

    expect(result.parseErrors).toEqual([]);
    expect(result.definitions).toMatchObject([
      {
        kind: 'component', name: 'Health', modifiers: ['internal', 'table'], fields: [
          { name: 'Value', attributes: [{ name: 'public' }], typeRef: { name: 'FP' } },
          { name: 'RegenTimer', attributes: [{ name: 'private' }], typeRef: { name: 'FP' } },
          { name: 'NextRegen', attributes: [{ name: 'internal' }], typeRef: { name: 'FP' } },
        ],
      },
      { kind: 'struct', name: 'State', modifiers: ['internal'], fields: [{ name: 'Current' }] },
      { kind: 'enum', name: 'Mode', modifiers: ['public'] },
    ]);

    const { projectModel, uri } = setupDocument(source);
    const [health, state, mode] = handleDocumentSymbol({ textDocument: { uri } }, projectModel);
    expect(health).toMatchObject({
      name: 'Health', detail: 'internal table component',
      range: { start: { line: 0, character: 0 } },
      selectionRange: { start: { line: 0, character: 25 }, end: { line: 0, character: 31 } },
    });
    expect(state.detail).toBe('internal struct');
    expect(mode.detail).toBe('public enum');
  });

  it('preserves the names and parameter types of struct signals', () => {
    const source = `signal struct OnHit(FP damage, entity_ref target);
signal OnStart;
signal struct(FP value);
signal @struct(FP value);`;
    const result = parse(source, URI);

    expect(result.parseErrors).toEqual([]);
    expect(result.definitions.map(def => def.name)).toEqual(['OnHit', 'OnStart', 'struct', '@struct']);

    const { projectModel, uri } = setupDocument(source);
    const [onHit, onStart, namedStruct, escapedStruct] = handleDocumentSymbol({ textDocument: { uri } }, projectModel);
    expect(onHit).toMatchObject({
      name: 'OnHit', detail: 'signal struct(FP damage, entity_ref target)',
      selectionRange: { start: { line: 0, character: 14 }, end: { line: 0, character: 19 } },
      children: [{ name: 'damage', detail: 'FP' }, { name: 'target', detail: 'entity_ref' }],
    });
    expect(onStart.detail).toBe('()');
    expect(namedStruct.detail).toBe('(FP value)');
    expect(escapedStruct.detail).toBe('(FP value)');
    expect(projectModel.getSymbolTable().lookup('OnHit')?.detail).toBe('signal struct(FP, entity_ref)');
  });

  it('retains declarations, fields and enum members from both conditional branches', () => {
    const result = parse(`#ifdef ENABLED
table component Health {
  FP Base;
  #ifndef NO_REGEN
  FP Regen;
  #else
  FP Boost;
  #endif
  FP Last;
}
#else
component Other { FP Value; }
#endif
enum Mode {
  #ifdef FAST
  Fast,
  #else
  Slow,
  #endif
  Default
}`, URI);

    expect(result.parseErrors).toEqual([]);
    expect(result.definitions).toMatchObject([
      { name: 'Health', fields: [{ name: 'Base' }, { name: 'Regen' }, { name: 'Boost' }, { name: 'Last' }] },
      { name: 'Other', fields: [{ name: 'Value' }] },
      { name: 'Mode', enumMembers: [{ name: 'Fast' }, { name: 'Slow' }, { name: 'Default' }] },
    ]);
  });

  it('preserves same-line pragma values and size-less component imports', () => {
    const result = parse('#pragma module Asteroids\r\nimport component Game.External;\r\ncomponent Ship { FP Score; }', URI);

    expect(result.parseErrors).toEqual([]);
    expect(result.definitions).toMatchObject([
      { kind: 'pragma', key: 'module', value: 'Asteroids' },
      { kind: 'import', name: 'Game.External', importKind: 'component' },
      { kind: 'component', name: 'Ship', fields: [{ name: 'Score' }] },
    ]);
  });

  it('parses component imports with storage modifiers and optional sizes', () => {
    const result = parse(`import component Sized(32);
import table component Game.Table;
import singleton component Singleton;
import singleton Legacy;`, URI);

    expect(result.parseErrors).toEqual([]);
    expect(result.definitions).toMatchObject([
      { kind: 'import', importKind: 'component', name: 'Sized', size: 32 },
      { kind: 'import', importKind: 'component', name: 'Game.Table', table: true },
      { kind: 'import', importKind: 'singleton', name: 'Singleton' },
      { kind: 'import', importKind: 'singleton', name: 'Legacy' },
    ]);
  });

  it('keeps inline fields and the declaration after a missing directive operand', () => {
    const result = parse(`component Inline { #ifdef FEATURE FP One; #else FP Two; #endif FP Last; }
#ifdef
component Next { FP Value; }
#endif`, URI);

    expect(result.parseErrors).toEqual([]);
    expect(result.definitions).toMatchObject([
      { name: 'Inline', fields: [{ name: 'One' }, { name: 'Two' }, { name: 'Last' }] },
      { name: 'Next', fields: [{ name: 'Value' }] },
    ]);
  });

  it('preserves escaped names that match new modifier keywords', () => {
    const result = parse(`struct @private { FP @table; }
public struct @table { @private @public; }
table component @public { @table @internal; }
signal struct @struct(@table @private);`, URI);

    expect(result.parseErrors).toEqual([]);
    expect(result.definitions).toMatchObject([
      { kind: 'struct', name: '@private', fields: [{ name: '@table', typeRef: { name: 'FP' } }] },
      { kind: 'struct', name: '@table', fields: [{ name: '@public', typeRef: { name: '@private' } }] },
      { kind: 'component', name: '@public', fields: [{ name: '@internal', typeRef: { name: '@table' } }] },
      { kind: 'signal', name: '@struct', parameters: [{ name: '@private', typeRef: { name: '@table' } }] },
    ]);
  });

  it('preserves legacy type references that match access modifier keywords', () => {
    const result = parse(`struct internal { FP Value; }
struct public { FP Value; }
struct private { FP Value; }
component Holder {
  internal First;
  public Second;
  private Third;
  internal table;
  internal<FP> Generic;
  public.Game Qualified;
  private? Nullable;
  internal list<FP> Modified;
  public internal AccessType;
}`, URI);

    expect(result.parseErrors).toEqual([]);
    expect(result.definitions.find(def => def.name === 'Holder')).toMatchObject({
      fields: [
        { name: 'First', typeRef: { name: 'internal' }, attributes: [] },
        { name: 'Second', typeRef: { name: 'public' }, attributes: [] },
        { name: 'Third', typeRef: { name: 'private' }, attributes: [] },
        { name: 'table', typeRef: { name: 'internal' }, attributes: [] },
        { name: 'Generic', typeRef: { name: 'internal', genericArgs: [{ name: 'FP' }] }, attributes: [] },
        { name: 'Qualified', typeRef: { name: 'public.Game' }, attributes: [] },
        { name: 'Nullable', typeRef: { name: 'private', isNullable: true }, attributes: [] },
        { name: 'Modified', typeRef: { name: 'list', genericArgs: [{ name: 'FP' }] }, attributes: [{ name: 'internal' }] },
        { name: 'AccessType', typeRef: { name: 'internal' }, attributes: [{ name: 'public' }] },
      ],
    });
  });

  it.each([
    '#pragma module',
    'struct Broken { private',
    'struct Broken { public FP',
    'signal struct OnHit(',
    'signal struct',
    'struct',
  ])('keeps the next table component and its fields after %s', prefix => {
    const result = parse(`${prefix}\ntable component Next { FP Value; }`, URI);

    expect(result.definitions.find(def => def.name === 'Next')).toMatchObject({
      kind: 'component', modifiers: ['table'], fields: [{ name: 'Value' }],
    });
  });

  it('keeps the access modifier of a declaration after an unfinished field', () => {
    const result = parse('struct Broken { private\ninternal component Next { FP Value; }', URI);

    expect(result.definitions.find(def => def.name === 'Next')).toMatchObject({
      kind: 'component', modifiers: ['internal'], fields: [{ name: 'Value' }],
    });
  });
});
