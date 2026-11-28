import { Position } from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { type QtnToken, tokenize, TokenType } from './lexer.js';

function isName(token: QtnToken | undefined): boolean {
  return token?.type === TokenType.identifier || token?.type === TokenType.keyword;
}

export function getIdentifierAtPosition(document: TextDocument, position: Position): string | null {
  const tokens = tokenize(document.getText());
  const index = tokens.findIndex(token => isName(token) && token.range.start.line === position.line &&
    token.range.start.character <= position.character && position.character <= token.range.end.character);
  if (index < 0) return null;

  const isDot = (token: QtnToken | undefined) => token?.type === TokenType.punctuation && token.value === '.';
  let first = index;
  let last = index;
  while (isDot(tokens[first - 1]) && isName(tokens[first - 2])) first -= 2;
  while (isDot(tokens[last + 1]) && isName(tokens[last + 2])) last += 2;
  return tokens.slice(first, last + 1).map(token => token.value).join('');
}

/** Mask comments/strings while preserving UTF-16 offsets and line endings. */
export function getCodeContext(text: string, offset: number): {
  code: string;
  inCommentOrString: boolean;
} {
  const chars = text.slice(0, offset).split('');
  let state: 'code' | 'string' | 'lineComment' | 'blockComment' = 'code';
  const mask = (index: number) => {
    if (chars[index] !== '\r' && chars[index] !== '\n') chars[index] = ' ';
  };

  for (let i = 0; i < chars.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (state === 'lineComment') {
      if (ch === '\n' || ch === '\r') state = 'code';
      mask(i);
    } else if (state === 'blockComment') {
      mask(i);
      if (ch === '*' && next === '/' && i + 1 < chars.length) {
        mask(++i);
        state = 'code';
      }
    } else if (state === 'string') {
      mask(i);
      if (ch === '\\' && i + 1 < chars.length) mask(++i);
      else if (ch === '"') state = 'code';
    } else if (ch === '"') {
      mask(i);
      state = 'string';
    } else if (ch === '/' && (next === '/' || next === '*') && i + 1 < chars.length) {
      mask(i);
      mask(++i);
      state = next === '/' ? 'lineComment' : 'blockComment';
    }
  }

  return { code: chars.join(''), inCommentOrString: state !== 'code' };
}
