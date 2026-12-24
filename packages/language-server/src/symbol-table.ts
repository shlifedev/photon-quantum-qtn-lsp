// Symbol Table for QTN Language Server
import { SymbolKind, Location, Range } from 'vscode-languageserver';
import {
  MISSING_IDENTIFIER,
  QtnDocument,
  Definition,
  TypeDefinition,
  EventDefinition,
  SignalDefinition,
  InputDefinition,
  GlobalDefinition,
  ImportDefinition,
  DefineDefinition,
  FieldDefinition,
  EnumMemberDefinition,
  ParameterDefinition,
  NodeKind,
  SourceRange,
} from './ast.js';
import {
  ALL_BUILTIN_TYPES,
  BuiltinTypeInfo,
  getDescription,
} from './builtins.js';
import { getLocale } from './locale.js';
import { buildEventDetail, buildSignalDetail, buildTypeDefinitionDetail, formatParameterType, formatTypeReference } from './symbol-format.js';

// Symbol information for types, constants, and definitions
export interface SymbolInfo {
  readonly name: string;
  readonly kind: SymbolKind;
  readonly location: Location;
  readonly detail: string;
  readonly children: readonly SymbolInfo[];
  readonly source: 'builtin' | 'user' | 'import';
  readonly declarations?: readonly Location[];
}

type UserDefinitionKind = Exclude<Definition['kind'], 'import' | 'using' | 'pragma'>;
interface UserDeclaration {
  kind: UserDefinitionKind;
  symbol: SymbolInfo;
}

export type SymbolIndex = Pick<SymbolTable, 'types' | 'constants' | 'imports' | 'lookup' | 'fuzzySearch' | 'values'>;

interface SearchEntry {
  lowerName: string;
  symbol: SymbolInfo;
}

// Convert NodeKind to LSP SymbolKind
export function nodeKindToSymbolKind(kind: NodeKind): SymbolKind {
  switch (kind) {
    case 'component':
      return SymbolKind.Class;
    case 'struct':
      return SymbolKind.Struct;
    case 'enum':
    case 'flags':
      return SymbolKind.Enum;
    case 'union':
      return SymbolKind.Struct;
    case 'event':
      return SymbolKind.Event;
    case 'signal':
      return SymbolKind.Function;
    case 'input':
      return SymbolKind.Interface;
    case 'global':
      return SymbolKind.Namespace;
    case 'asset':
      return SymbolKind.Class;
    case 'define':
      return SymbolKind.Constant;
    case 'field':
      return SymbolKind.Field;
    case 'enumMember':
      return SymbolKind.EnumMember;
    case 'parameter':
      return SymbolKind.Variable;
    case 'import':
    case 'using':
    case 'pragma':
    default:
      return SymbolKind.Module;
  }
}

// Convert SourceRange to LSP Range
function sourceRangeToRange(sourceRange: SourceRange): Range {
  return {
    start: {
      line: sourceRange.start.line,
      character: sourceRange.start.character,
    },
    end: {
      line: sourceRange.end.line,
      character: sourceRange.end.character,
    },
  };
}

// Create Location from SourceRange and file URI
function createLocation(fileUri: string, sourceRange: SourceRange): Location {
  return {
    uri: fileUri,
    range: sourceRangeToRange(sourceRange),
  };
}

// Symbol Table class
export class SymbolTable {
  private readonly typeSymbols = new Map<string, SymbolInfo>();
  private readonly constantSymbols = new Map<string, SymbolInfo>();
  private readonly importedDefinitions: ImportDefinition[] = [];
  private searchEntries: SearchEntry[] = [];
  private searchCacheDirty = true;
  private readonly userDeclarations = new Map<string, [UserDeclaration, ...UserDeclaration[]]>();

  get types(): ReadonlyMap<string, SymbolInfo> { return this.typeSymbols; }
  get constants(): ReadonlyMap<string, SymbolInfo> { return this.constantSymbols; }
  get imports(): readonly ImportDefinition[] { return this.importedDefinitions; }

  *values(): IterableIterator<SymbolInfo> {
    yield* this.typeSymbols.values();
    yield* this.constantSymbols.values();
  }

  // Build symbol table from parsed QTN document
  buildFromDocument(doc: QtnDocument): void {
    this.typeSymbols.clear();
    this.constantSymbols.clear();
    this.importedDefinitions.length = 0;
    this.userDeclarations.clear();
    this.invalidateSearchCache();

    for (const def of doc.definitions) {
      this.processDefinition(def, doc.uri);
    }
  }

  // Add symbols from a document WITHOUT clearing existing symbols
  // Used by ProjectModel to incrementally build symbol table from multiple documents
  addFromDocument(doc: QtnDocument): void {
    this.invalidateSearchCache();
    for (const def of doc.definitions) {
      this.processDefinition(def, doc.uri);
    }
  }

  // Process a single definition and add to symbol table
  private processDefinition(def: Definition, fileUri: string): void {
    if (def.name?.includes(MISSING_IDENTIFIER)) return;
    switch (def.kind) {
      case 'component':
      case 'struct':
      case 'enum':
      case 'flags':
      case 'union':
      case 'asset':
        this.processTypeDefinition(def, fileUri);
        break;
      case 'event':
        this.processEventDefinition(def, fileUri);
        break;
      case 'signal':
        this.processSignalDefinition(def, fileUri);
        break;
      case 'input':
      case 'global':
        this.processFieldBlock(def, fileUri);
        break;
      case 'import':
        this.importedDefinitions.push(def);
        this.processImportDefinition(def, fileUri);
        break;
      case 'using':
        this.importedDefinitions.push(def);
        break;
      case 'define':
        this.processDefineDefinition(def, fileUri);
        break;
      case 'pragma':
        // Skip pragma definitions - they don't create symbols
        break;
    }
  }

  private processImportDefinition(def: ImportDefinition, fileUri: string): void {
    const existing = this.types.get(def.name);
    if (existing && existing.source !== 'import') {
      return;
    }

    const symbol: SymbolInfo = {
      name: def.name,
      kind: this.importKindToSymbolKind(def.importKind),
      location: createLocation(fileUri, def.range),
      detail: this.buildImportDetail(def),
      children: [],
      source: 'import',
    };

    this.typeSymbols.set(def.name, symbol);
  }

  private importKindToSymbolKind(kind: ImportDefinition['importKind']): SymbolKind {
    switch (kind) {
      case 'struct':
        return SymbolKind.Struct;
      case 'enum':
        return SymbolKind.Enum;
      case 'singleton':
      case 'component':
      case 'type':
      default:
        return SymbolKind.Class;
    }
  }

  private buildImportDetail(def: ImportDefinition): string {
    if (def.importKind === 'struct' && def.size !== undefined) {
      return `import struct (${def.size ?? ''})`;
    }
    if (def.importKind === 'enum' && def.underlyingType) {
      return `import enum (${def.underlyingType})`;
    }
    return `import ${def.importKind}`;
  }

  // Process type definition (component, struct, enum, flags, union, asset)
  private processTypeDefinition(def: TypeDefinition, fileUri: string): void {
    const children = [
      ...def.fields.map(field => this.createFieldSymbol(field, fileUri)),
      ...def.enumMembers.map(member => this.createEnumMemberSymbol(member, fileUri)),
    ];

    const detail = buildTypeDefinitionDetail(def);

    const symbol: SymbolInfo = {
      name: def.name,
      kind: nodeKindToSymbolKind(def.kind),
      location: createLocation(fileUri, def.nameRange),
      detail,
      children,
      source: 'user',
    };

    this.addUserSymbol(def.kind, symbol);
  }

  // Process event definition
  private processEventDefinition(def: EventDefinition, fileUri: string): void {
    const children = def.fields.map(field => this.createFieldSymbol(field, fileUri));

    const detail = buildEventDetail(def);

    const symbol: SymbolInfo = {
      name: def.name,
      kind: SymbolKind.Event,
      location: createLocation(fileUri, def.nameRange),
      detail,
      children,
      source: 'user',
    };

    this.addUserSymbol(def.kind, symbol);
  }

  // Process signal definition
  private processSignalDefinition(def: SignalDefinition, fileUri: string): void {
    const detail = buildSignalDetail(def);
    const children = def.parameters.map((parameter) => this.createParameterSymbol(parameter, fileUri));

    const symbol: SymbolInfo = {
      name: def.name,
      kind: SymbolKind.Function,
      location: createLocation(fileUri, def.nameRange),
      detail,
      children,
      source: 'user',
    };

    this.addUserSymbol(def.kind, symbol);
  }

  private processFieldBlock(def: InputDefinition | GlobalDefinition, fileUri: string): void {
    const symbol: SymbolInfo = {
      name: def.kind,
      kind: nodeKindToSymbolKind(def.kind),
      location: createLocation(fileUri, def.range),
      detail: def.kind,
      children: def.fields.map(field => this.createFieldSymbol(field, fileUri)),
      source: 'user',
    };

    this.addUserSymbol(def.kind, symbol);
  }

  // Process #define constant
  private processDefineDefinition(def: DefineDefinition, fileUri: string): void {
    const symbol: SymbolInfo = {
      name: def.name,
      kind: SymbolKind.Constant,
      location: createLocation(fileUri, def.range),
      detail: `#define ${def.name}${def.value === null ? '' : ` = ${def.value}`}`,
      children: [],
      source: 'user',
    };

    this.addUserSymbol(def.kind, symbol);
  }

  /** Keep every declaration; aggregate members for types split across files. */
  private addUserSymbol(kind: UserDefinitionKind, symbol: SymbolInfo): void {
    const key = `${kind === 'define' ? 'constant' : 'type'}:${symbol.name}`;
    const declaration = { kind, symbol };
    let parts = this.userDeclarations.get(key);
    if (parts) {
      parts.push(declaration);
    } else {
      parts = [declaration];
      this.userDeclarations.set(key, parts);
    }
    parts.sort((a, b) => compareLocations(a.symbol.location, b.symbol.location));
    const target = kind === 'define' ? this.constantSymbols : this.typeSymbols;
    target.set(symbol.name, aggregateDeclarations(parts));
  }

  // Create field symbol
  private createFieldSymbol(field: FieldDefinition, fileUri: string): SymbolInfo {
    const typeStr = formatTypeReference(field.typeRef);
    return {
      name: field.name,
      kind: SymbolKind.Field,
      location: createLocation(fileUri, field.range),
      detail: `${field.name}: ${typeStr}`,
      children: [],
      source: 'user',
    };
  }

  // Create enum member symbol
  private createEnumMemberSymbol(member: EnumMemberDefinition, fileUri: string): SymbolInfo {
    const valueStr = member.value === undefined ? '' : member.value === null ? ' =' : ` = ${member.value}`;
    return {
      name: member.name,
      kind: SymbolKind.EnumMember,
      location: createLocation(fileUri, member.range),
      detail: `${member.name}${valueStr}`,
      children: [],
      source: 'user',
    };
  }

  // Create signal parameter symbol
  private createParameterSymbol(parameter: ParameterDefinition, fileUri: string): SymbolInfo {
    const typeStr = formatParameterType(parameter);
    return {
      name: parameter.name,
      kind: SymbolKind.Variable,
      location: createLocation(fileUri, parameter.range),
      detail: `${parameter.name}: ${typeStr}`,
      children: [],
      source: 'user',
    };
  }

  // Pre-populate symbol table with built-in types
  mergeBuiltins(): void {
    this.invalidateSearchCache();
    for (const builtin of ALL_BUILTIN_TYPES) {
      const symbol = this.createBuiltinSymbol(builtin);
      // Don't overwrite user-defined types
      if (!this.types.has(symbol.name)) {
        this.typeSymbols.set(symbol.name, symbol);
      }
    }
  }

  // Create symbol from builtin type info
  private createBuiltinSymbol(builtin: BuiltinTypeInfo): SymbolInfo {
    return {
      name: builtin.name,
      kind: builtin.category === 'primitive' ? SymbolKind.Struct : SymbolKind.Class,
      location: {
        uri: 'builtin://',
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
      },
      detail: getDescription(builtin, getLocale()),
      children: [],
      source: 'builtin',
    };
  }

  // Lookup symbol by exact name
  lookup(name: string): SymbolInfo | undefined {
    return this.types.get(name) || this.constants.get(name);
  }

  // Fuzzy search for symbols (case-insensitive substring matching)
  fuzzySearch(query: string): SymbolInfo[] {
    this.rebuildSearchEntriesIfNeeded();

    const lowerQuery = query.toLowerCase();
    const results: Array<{ symbol: SymbolInfo; score: number }> = [];

    for (const entry of this.searchEntries) {
      let score = 0;

      if (entry.lowerName === lowerQuery) {
        score = 3; // Exact match
      } else if (entry.lowerName.startsWith(lowerQuery)) {
        score = 2; // Prefix match
      } else if (entry.lowerName.includes(lowerQuery)) {
        score = 1; // Contains match
      }

      if (score > 0) {
        results.push({ symbol: entry.symbol, score });
      }
    }

    // Sort by score (descending), then by name (ascending)
    results.sort((a, b) => {
      if (a.score !== b.score) {
        return b.score - a.score;
      }
      return a.symbol.name.localeCompare(b.symbol.name);
    });

    return results.map(r => r.symbol);
  }

  private rebuildSearchEntriesIfNeeded(): void {
    if (!this.searchCacheDirty) {
      return;
    }

    this.searchEntries = [...this.values()].map(symbol => ({ lowerName: symbol.name.toLowerCase(), symbol }));

    this.searchCacheDirty = false;
  }

  private invalidateSearchCache(): void {
    this.searchCacheDirty = true;
  }
}

function aggregateDeclarations(parts: readonly [UserDeclaration, ...UserDeclaration[]]): SymbolInfo {
  const first = parts[0];
  const mergeChildren = first.kind !== 'signal' && first.kind !== 'define';
  return {
    ...first.symbol,
    declarations: parts.map(part => part.symbol.location),
    children: mergeChildren
      ? parts.filter(part => part.kind === first.kind).flatMap(part => part.symbol.children)
      : first.symbol.children,
  };
}

function compareLocations(a: Location, b: Location): number {
  if (a.uri !== b.uri) return a.uri < b.uri ? -1 : 1;
  return a.range.start.line - b.range.start.line || a.range.start.character - b.range.start.character;
}
