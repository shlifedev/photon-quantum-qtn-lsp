import { Position } from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { type QtnToken, scanCode, tokenize, TokenType } from './lexer.js';
import { SourceRange } from './ast.js';

function isName(token: QtnToken | undefined): boolean {
  return token?.type === TokenType.identifier || token?.type === TokenType.keyword;
}

export interface NameSelection {
  name: string;
  nameRange: SourceRange;
  tokenRange: SourceRange;
}

export function getNameAtPosition(document: TextDocument, position: Position): NameSelection | null {
  const tokens = tokenize(document.getText());
  const index = tokens.findIndex(token => isName(token) && token.range.start.line === position.line &&
    token.range.start.character <= position.character && position.character <= token.range.end.character);
  if (index < 0) return null;

  const isDot = (token: QtnToken | undefined) => token?.type === TokenType.punctuation && token.value === '.';
  let first = index;
  let last = index;
  while (isDot(tokens[first - 1]) && isName(tokens[first - 2])) first -= 2;
  while (isDot(tokens[last + 1]) && isName(tokens[last + 2])) last += 2;
  return {
    name: tokens.slice(first, last + 1).map(token => token.value).join(''),
    nameRange: { start: tokens[first].range.start, end: tokens[last].range.end },
    tokenRange: tokens[index].range,
  };
}

/** Mask comments/strings while preserving UTF-16 offsets and line endings. */
export function getCodeContext(text: string, offset: number): {
  code: string;
  tokens: QtnToken[];
  inCommentOrString: boolean;
} {
  const prefix = text.slice(0, offset);
  const { tokens, regions } = scanCode(prefix);
  const chars = prefix.split('');
  for (const region of regions) {
    for (let i = region.start; i < region.end; i++) {
      if (chars[i] !== '\r' && chars[i] !== '\n') chars[i] = ' ';
    }
  }
  const lastRegion = regions.at(-1);
  return {
    code: chars.join(''),
    tokens,
    inCommentOrString: lastRegion?.end === prefix.length && !lastRegion.terminated,
  };
}
