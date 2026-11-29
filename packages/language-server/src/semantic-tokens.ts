// Semantic Tokens Provider for QTN Language Server
// Provides semantic token data for type references resolved via the symbol table.

import {
  SemanticTokensParams,
  SemanticTokens,
  SemanticTokensBuilder,
} from 'vscode-languageserver';
import { SymbolKind } from 'vscode-languageserver';
import { collectTypeReferences, EventDefinition } from './ast.js';
import { ProjectModel } from './project-model.js';
import { SymbolInfo } from './symbol-table.js';

// Token types legend — order matters (index = token type ID)
export const tokenTypes = [
  'type',        // 0: generic type
  'enum',        // 1: enum / flags
  'struct',      // 2: struct / union
  'class',       // 3: component / asset
  'event',       // 4: event
  'function',    // 5: signal
];

export const tokenModifiers: string[] = [];

// Map LSP SymbolKind → semantic token type index
function symbolKindToTokenType(kind: SymbolKind): number {
  switch (kind) {
    case SymbolKind.Enum:
      return 1; // enum
    case SymbolKind.Struct:
      return 2; // struct
    case SymbolKind.Class:
      return 3; // class (component, asset, quantum builtins)
    case SymbolKind.Event:
      return 4; // event
    case SymbolKind.Function:
      return 5; // function (signal)
    default:
      return 0; // type (fallback)
  }
}

// Token data: line, char, length, tokenType, tokenModifiers
interface TokenData {
  line: number;
  char: number;
  length: number;
  tokenType: number;
  tokenModifiers: number;
}

export function handleSemanticTokensFull(
  params: SemanticTokensParams,
  projectModel: ProjectModel,
): SemanticTokens {
  const uri = params.textDocument.uri;
  const doc = projectModel.getDocument(uri);
  if (!doc) {
    return { data: [] };
  }

  const symbolTable = projectModel.getSymbolTable();
  const tokens: TokenData[] = [];

  for (const def of doc.definitions) {
    const typeRefs = collectTypeReferences(def);

    for (const typeRef of typeRefs) {
      const symbol = symbolTable.lookup(typeRef.name);
      if (!symbol || symbol.source === 'builtin') {
        // Skip unknown types and built-in types (TextMate grammar handles builtin highlighting)
        continue;
      }

      const tokenType = symbolKindToTokenType(symbol.kind);

      const length = typeRef.name.slice(typeRef.name.lastIndexOf('.') + 1).length;
      const { end } = typeRef.nameRange;

      tokens.push({
        line: end.line,
        char: end.character - length,
        length,
        tokenType,
        tokenModifiers: 0,
      });
    }

    // Handle event parent type reference (inheritance)
    if (def.kind === 'event') {
      const eventDef = def as EventDefinition;
      if (eventDef.parentName && eventDef.parentNameRange) {
        const parentSymbol = symbolTable.lookup(eventDef.parentName);
        if (parentSymbol && parentSymbol.source !== 'builtin') {
          tokens.push({
            line: eventDef.parentNameRange.start.line,
            char: eventDef.parentNameRange.start.character,
            length: eventDef.parentName.length,
            tokenType: symbolKindToTokenType(parentSymbol.kind),
            tokenModifiers: 0,
          });
        }
      }
    }
  }

  // Sort tokens by position (required for delta encoding)
  tokens.sort((a, b) => {
    if (a.line !== b.line) return a.line - b.line;
    return a.char - b.char;
  });

  // Build SemanticTokens data using delta encoding
  const builder = new SemanticTokensBuilder();
  for (const token of tokens) {
    builder.push(token.line, token.char, token.length, token.tokenType, token.tokenModifiers);
  }

  return builder.build();
}
