import { describe, expect, it } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { handleCompletion } from '../completion.js';
import { handleDefinition } from '../definition.js';
import { handleHover } from '../hover.js';
import { handleSemanticTokensFull, tokenTypes } from '../semantic-tokens.js';
import { setupDocument } from './helpers.js';

function atMarker(source: string, uri?: string) {
  const offset = source.indexOf('|');
  const text = source.slice(0, offset) + source.slice(offset + 1);
  const fixture = setupDocument(text, uri);
  const position = TextDocument.create(fixture.uri, 'qtn', 1, text).positionAt(offset);
  return { ...fixture, params: { textDocument: { uri: fixture.uri }, position } };
}

describe('Shared name context across navigation features', () => {
  it('treats an event parent with a keyword name as a reference', () => {
    const { uri, params, projectModel, documents } = atMarker('event internal {}\nevent Child : inter|nal {}');
    expect(handleDefinition(params, projectModel, documents)).toEqual({
      uri, range: { start: { line: 0, character: 6 }, end: { line: 0, character: 14 } },
    });
    expect(handleHover(params, projectModel, documents)?.contents).toMatchObject({ value: expect.stringContaining('**event**') });
    expect(handleSemanticTokensFull({ textDocument: { uri } }, projectModel).data).toEqual([
      1, 14, 8, tokenTypes.indexOf('event'), 0,
    ]);
  });

  it.each([
    'struct Health {}\ncomponent Player { FP Hea|lth; }',
    'struct Health {}\nsignal OnHit(FP Hea|lth);',
    'struct Health {}\nenum State { Hea|lth }',
  ])('does not resolve a member name to an unrelated top-level type: %s', source => {
    const { params, projectModel, documents } = atMarker(source);
    expect(handleDefinition(params, projectModel, documents)).toBeNull();
    expect(handleHover(params, projectModel, documents)).toBeNull();
  });

  it.each(['struct internal| {}', 'struct internal {}\ncomponent Player { internal| Value; }'])('keeps the selected name role at its right edge: %s', source => {
    const { params, projectModel, documents } = atMarker(source);
    expect(handleHover(params, projectModel, documents)?.contents).toMatchObject({ value: expect.stringContaining('**struct**') });
  });

  it('recognizes a declaration when the request URI uses percent encoding', () => {
    const { params, projectModel, documents } = atMarker('struct inter|nal {}', 'file:///project/%40src/Player.qtn');
    expect(handleHover(params, projectModel, documents)?.contents).toMatchObject({ value: expect.stringContaining('**struct**') });
  });

  it('counts signal parameters as parameters', () => {
    const { params, projectModel, documents } = atMarker('signal On|Hit(FP amount, EntityRef target);');
    expect(handleHover(params, projectModel, documents)?.contents).toMatchObject({ value: expect.stringContaining('(2 parameters)') });
  });

  it('does not navigate from an access modifier to a type with the same name', () => {
    const { params, projectModel, documents } = atMarker('struct internal {}\ninter|nal component Player {}');
    expect(handleDefinition(params, projectModel, documents)).toBeNull();
    expect(handleHover(params, projectModel, documents)?.contents).toMatchObject({ value: expect.stringContaining('(modifier)') });
  });

  it('uses the same open document through equivalent URI spellings', () => {
    const { params, projectModel, documents } = atMarker('struct inter|nal {}', 'file:///project/%40src/Player.qtn');
    const aliasParams = { ...params, textDocument: { uri: 'file:///project/@src/Player.qtn' } };
    expect(handleHover(aliasParams, projectModel, documents)).toEqual(handleHover(params, projectModel, documents));
    expect(handleDefinition(aliasParams, projectModel, documents)).toEqual(handleDefinition(params, projectModel, documents));
    expect(handleCompletion(aliasParams, projectModel, documents)).toEqual(handleCompletion(params, projectModel, documents));
  });
});

describe('Completion declaration context', () => {
  it.each(['component', 'struct', 'event'])('does not treat a %s named input as an input block', kind => {
    const { params, projectModel, documents } = atMarker(`${kind} input {\n|\n}`);
    const labels = handleCompletion(params, projectModel, documents).map(item => item.label);
    expect(labels).toContain('FP');
    expect(labels).not.toContain('button');
  });

  it.each(['signal component()', 'signal struct global()', 'signal event()'])('keeps input context after a signal without a semicolon: %s', header => {
    const { params, projectModel, documents } = atMarker(`${header}\ninput {\n|\n}`);
    expect(handleCompletion(params, projectModel, documents).map(item => item.label)).toContain('button');
  });

  it('keeps input context through comments in its header', () => {
    const { params, projectModel, documents } = atMarker('input /* header */ {\n|\n}');
    expect(handleCompletion(params, projectModel, documents).map(item => item.label)).toContain('button');
  });

  it.each(['{', '}', 'input', '#pragma', '#ifdef'])('ignores a string that looks like a context token: %s', content => {
    const { params, projectModel, documents } = atMarker(`input {\n[Tooltip("${content}")]\n|\n}`);
    const labels = handleCompletion(params, projectModel, documents).map(item => item.label);
    expect(labels).toContain('FP');
    expect(labels).toContain('button');
  });
});
