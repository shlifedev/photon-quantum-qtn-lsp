import { describe, expect, it } from 'vitest';
import { handleCompletion } from '../completion.js';
import { handleHover } from '../hover.js';
import { setupDocument } from './helpers.js';

function complete(source: string) {
  const { uri, projectModel, documents } = setupDocument(source);
  const lines = source.split('\n');
  return handleCompletion({ textDocument: { uri }, position: { line: lines.length - 1, character: (lines.at(-1) ?? '').length } }, projectModel, documents).map(item => item.label);
}

describe('Quantum 3.1 editor suggestions', () => {
  it('offers the new declaration modifiers and directives', () => {
    expect(complete('')).toEqual(expect.arrayContaining(['table', 'public', 'internal', '#ifdef', '#ifndef', '#else', '#endif']));
  });

  it.each(['signal struct OnHit(', 'signal struct OnHit(EntityRef target,\n'])('offers parameter types in %s', source => {
    const labels = complete(source);
    expect(labels).toEqual(expect.arrayContaining(['GameTimer', 'FP', 'EntityRef']));
    expect(labels).not.toContain('component');
  });

  it('offers field access modifiers and GameTimer', () => {
    expect(complete('table component State {\n')).toEqual(expect.arrayContaining(['public', 'private', 'internal', 'GameTimer', 'CharacterJoint3D', 'EntityGroup']));
  });

  it('offers enum underlying types after access modifiers', () => {
    const labels = complete('internal enum State : ');
    expect(labels).toContain('Byte');
    expect(labels).not.toContain('component');
  });

  it('offers the module pragma and does not interpret a directive operand as a signal', () => {
    expect(complete('#pragma ')).toContain('module');
    expect(complete('#ifdef signal\nstruct Data {\n')).toContain('GameTimer');
    expect(complete('#pragma module ')).toEqual([]);
  });

  it('completes imported component modifiers and inline conditional fields', () => {
    expect(complete('import ')).toContain('table');
    expect(complete('import table ')).toEqual(['component']);
    expect(complete('component State { #ifdef DEBUG FP Value; #endif ')).toContain('GameTimer');
    expect(complete('component State { #ifdef DEBUG FP Value; #endif }')).toContain('component');
  });

  it('documents the game-time timer through hover', () => {
    const { uri, projectModel, documents } = setupDocument('component State { GameTimer Cooldown; }');
    const hover = handleHover({ textDocument: { uri }, position: { line: 0, character: 20 } }, projectModel, documents);
    expect(JSON.stringify(hover)).toContain('Quantum.GameTimer');
  });
});
