// Symbol Handlers for QTN Language Server
// Provides document and workspace symbol navigation

import {
  DocumentSymbolParams,
  DocumentSymbol,
  SymbolKind,
  Range,
  WorkspaceSymbolParams,
  SymbolInformation,
} from 'vscode-languageserver';
import { ProjectModel } from './project-model.js';
import { nodeKindToSymbolKind } from './symbol-table.js';
import { buildEventDetail, buildTypeDefinitionDetail, formatParameterType, formatTypeReference } from './symbol-format.js';
import {
  Definition,
  FieldDefinition,
  EnumMemberDefinition,
  ParameterDefinition,
  SourceRange,
} from './ast.js';

/**
 * Convert AST SourceRange to LSP Range
 */
function sourceRangeToLspRange(range: SourceRange): Range {
  return {
    start: { line: range.start.line, character: range.start.character },
    end: { line: range.end.line, character: range.end.character },
  };
}

function comparePositions(a: SourceRange['start'], b: SourceRange['start']): number {
  return a.line - b.line || a.character - b.character;
}

/**
 * Create DocumentSymbol for a field
 */
function createFieldSymbol(field: FieldDefinition): DocumentSymbol {
  return {
    name: field.name,
    kind: SymbolKind.Field,
    range: sourceRangeToLspRange(field.range),
    selectionRange: sourceRangeToLspRange(field.range),
    detail: formatTypeReference(field.typeRef),
  };
}

/**
 * Create DocumentSymbol for an enum member
 */
function createEnumMemberSymbol(member: EnumMemberDefinition): DocumentSymbol {
  return {
    name: member.name,
    kind: SymbolKind.EnumMember,
    range: sourceRangeToLspRange(member.range),
    selectionRange: sourceRangeToLspRange(member.range),
    detail: member.value === undefined ? undefined : member.value === null ? '=' : `= ${member.value}`,
  };
}

/**
 * Create DocumentSymbol for a signal parameter
 */
function createParameterSymbol(parameter: ParameterDefinition): DocumentSymbol {
  return {
    name: parameter.name,
    kind: SymbolKind.Variable,
    range: sourceRangeToLspRange(parameter.range),
    selectionRange: sourceRangeToLspRange(parameter.range),
    detail: formatParameterType(parameter),
  };
}

/**
 * Create DocumentSymbol for a top-level definition
 */
function createDefinitionSymbol(def: Definition): DocumentSymbol {
  const range = sourceRangeToLspRange(def.range);
  const nameRange = 'nameRange' in def ? def.nameRange : undefined;
  // Missing names may use a synthetic token past the declaration's end.
  // LSP requires the selection range to stay inside the enclosing range.
  const selectionRange = nameRange && comparePositions(range.start, nameRange.start) <= 0 &&
    comparePositions(nameRange.end, range.end) <= 0
    ? sourceRangeToLspRange(nameRange) : range;

  // Handle different definition types
  switch (def.kind) {
    case 'component':
    case 'struct':
    case 'enum':
    case 'flags':
    case 'union':
    case 'asset': {
      return {
        name: def.name,
        kind: nodeKindToSymbolKind(def.kind),
        range,
        selectionRange,
        detail: buildTypeDefinitionDetail(def),
        children: [...def.fields.map(createFieldSymbol), ...def.enumMembers.map(createEnumMemberSymbol)],
      };
    }

    case 'event': {
      return {
        name: def.name,
        kind: SymbolKind.Event,
        range,
        selectionRange,
        detail: buildEventDetail(def),
        children: def.fields.map(createFieldSymbol),
      };
    }

    case 'signal': {
      const paramTypes = def.parameters.map(p => `${formatParameterType(p)} ${p.name}`).join(', ');

      return {
        name: def.name,
        kind: SymbolKind.Function,
        range,
        selectionRange,
        detail: `${def.structArgs ? 'signal struct' : ''}(${paramTypes})`,
        children: def.parameters.map(createParameterSymbol),
      };
    }

    case 'input':
    case 'global': {
      return {
        name: def.kind,
        kind: nodeKindToSymbolKind(def.kind),
        range,
        selectionRange,
        detail: def.kind,
        children: def.fields.map(createFieldSymbol),
      };
    }

    case 'import':
    case 'using': {
      return {
        name: def.name,
        kind: SymbolKind.Module,
        range,
        selectionRange,
        detail: def.kind === 'using' ? 'using' : `import ${def.importKind}`,
      };
    }

    case 'pragma': {
      return {
        name: `#pragma ${def.key}`,
        kind: SymbolKind.Constant,
        range,
        selectionRange,
        detail: def.value,
      };
    }

    case 'define': {
      return {
        name: def.name,
        kind: SymbolKind.Constant,
        range,
        selectionRange,
        detail: def.value === null ? '#define' : `#define = ${def.value}`,
      };
    }
  }
}

function workspaceSymbolName(def: Definition): string {
  switch (def.kind) {
    case 'pragma':
      return `#pragma ${def.key}`;
    case 'input':
    case 'global':
      return def.kind;
    default:
      return def.name ?? def.kind;
  }
}

/**
 * Handle textDocument/documentSymbol request
 * Provides hierarchical symbol outline for the current document
 */
export function handleDocumentSymbol(
  params: DocumentSymbolParams,
  projectModel: ProjectModel
): DocumentSymbol[] {
  const doc = projectModel.getDocument(params.textDocument.uri);

  if (!doc) {
    return [];
  }

  const symbols: DocumentSymbol[] = [];

  for (const def of doc.definitions) {
    symbols.push(createDefinitionSymbol(def));
  }

  return symbols;
}

/**
 * Handle workspace/symbol request
 * Provides project-wide symbol search with fuzzy matching
 */
export function handleWorkspaceSymbol(
  params: WorkspaceSymbolParams,
  projectModel: ProjectModel
): SymbolInformation[] {
  const query = params.query.trim().toLowerCase();
  const results: Array<{ symbol: SymbolInformation; score: number }> = [];
  // Search the same declarations for empty and filtered queries. A name-keyed
  // table would hide partial declarations, using directives, and pragmas.
  for (const doc of projectModel.getAllDocuments().values()) {
    for (const def of doc.definitions) {
      const name = workspaceSymbolName(def);
      const lowerName = name.toLowerCase();
      const score = !query ? 1 : lowerName === query ? 3 : lowerName.startsWith(query) ? 2 : lowerName.includes(query) ? 1 : 0;
      if (score === 0) continue;
      results.push({
        score,
        symbol: { name, kind: nodeKindToSymbolKind(def.kind), location: { uri: doc.uri, range: sourceRangeToLspRange(def.range) } },
      });
    }
  }
  results.sort((a, b) => b.score - a.score || a.symbol.name.localeCompare(b.symbol.name) ||
    a.symbol.location.uri.localeCompare(b.symbol.location.uri) ||
    a.symbol.location.range.start.line - b.symbol.location.range.start.line ||
    a.symbol.location.range.start.character - b.symbol.location.range.start.character);
  return results.map(result => result.symbol);
}
