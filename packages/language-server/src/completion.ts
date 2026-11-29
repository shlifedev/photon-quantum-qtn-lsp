// Completion Handler for QTN Language Server
import {
  CompletionItem,
  CompletionItemKind,
  CompletionParams,
  SymbolKind,
} from 'vscode-languageserver';
import { ProjectModel } from './project-model.js';
import {
  TOP_LEVEL_KEYWORDS,
  IMPORT_SUB_KEYWORDS,
  ATTRIBUTES,
  ENUM_BASE_TYPES,
  PRIMITIVE_TYPES,
  QUANTUM_TYPES,
  COLLECTION_TYPES,
  SPECIAL_TYPES,
  FIELD_MODIFIER_KEYWORDS,
  KEYWORD_MAP,
  getDescription,
} from './builtins.js';
import { getLocale } from './locale.js';
import { getCodeContext } from './text-navigation.js';
import { DocumentLookup } from './document-lookup.js';
import { QtnToken, TokenType } from './lexer.js';
import { Definition, Position } from './ast.js';

// Completion context types
type CompletionContext =
  | 'pragma'
  | 'topLevel'
  | 'fieldType'
  | 'attribute'
  | 'inputBlock'
  | 'import'
  | 'importComponent'
  | 'enumBase'
  | 'typeArgument'
  | 'noSuggestions';

type Locale = 'ko' | 'en';

const topLevelCompletionCache = new Map<Locale, CompletionItem[]>();
const attributeCompletionCache = new Map<Locale, CompletionItem[]>();
const importCompletionCache = new Map<Locale, CompletionItem[]>();
const enumBaseCompletionCache = new Map<Locale, CompletionItem[]>();

/**
 * Main completion handler - analyzes cursor position and provides context-appropriate completions
 */
export function handleCompletion(
  params: CompletionParams,
  projectModel: ProjectModel,
  documents: DocumentLookup
): CompletionItem[] {
  const document = documents.get(params.textDocument.uri);
  if (!document) {
    return [];
  }

  const text = document.getText();
  const offset = document.offsetAt(params.position);

  const contextText = getCodeContext(text, offset);
  if (contextText.inCommentOrString) {
    return [];
  }

  // Detect completion context
  const context = detectContext(contextText.code, contextText.tokens, projectModel.getDocument(document.uri)?.definitions ?? []);

  // Generate completions based on context
  switch (context) {
    case 'pragma':
      return ['max_players', 'max_components', 'constants_class_name', 'module'].map(label => ({
        label, kind: CompletionItemKind.Keyword, detail: `#pragma ${label}`,
      }));
    case 'topLevel':
      return getTopLevelCompletions();
    case 'fieldType':
      return getFieldTypeCompletions(projectModel);
    case 'attribute':
      return getAttributeCompletions();
    case 'inputBlock':
      return getInputBlockCompletions(projectModel);
    case 'importComponent':
      return [{ label: 'component', kind: CompletionItemKind.Keyword }];
    case 'import':
      return getImportCompletions();
    case 'enumBase':
      return getEnumBaseCompletions();
    case 'typeArgument':
      return getTypeCompletions(projectModel);
    case 'noSuggestions':
      return [];
  }
}

const CONTEXT_DELIMITERS = new Set(['{', '}', '[', ']', '(', ')', '<', '>', ';', ',']);

/** Use parsed declarations for block kinds and lexical nesting for incomplete arguments. */
function detectContext(code: string, tokens: readonly QtnToken[], definitions: readonly Definition[]): CompletionContext {
  const declarationStarts = new Map(definitions.map(definition => [positionKey(definition.range.start), definition.kind]));
  const lineStart = Math.max(code.lastIndexOf('\n'), code.lastIndexOf('\r'));
  const line = code.slice(lineStart + 1);

  if (/^\s*#pragma\s+\w*$/.test(line)) return 'pragma';
  if (/^\s*#(?:pragma|define)\s/.test(line) || /^\s*#(?:ifdef|ifndef)(?:[ \t]+[\w@]*)?[ \t]*$/.test(line)) return 'noSuggestions';
  const blocks: CompletionContext[] = [];
  let pendingBlock: CompletionContext | undefined;
  const argumentsStack: { close: string; context: CompletionContext }[] = [];
  let previous = '';
  let beforePrevious = '';
  let thirdPrevious = '';
  for (let index = 0; index < tokens.length; index++) {
    const current = tokens[index];
    const token = current.value;
    if (current.type !== TokenType.identifier && current.type !== TokenType.keyword && current.type !== TokenType.punctuation) continue;
    if (token === '#pragma' || token === '#define') {
      while (tokens[index + 1]?.range.start.line === current.range.start.line) index++;
      continue;
    }
    if (token === '#ifdef' || token === '#ifndef') {
      if (tokens[index + 1]?.range.start.line === current.range.start.line) index++;
      continue;
    }
    if (token === '#else' || token === '#endif') continue;
    if (current.type !== TokenType.identifier && current.type !== TokenType.keyword && !CONTEXT_DELIMITERS.has(token)) continue;

    const declarationKind = declarationStarts.get(positionKey(current.range.start));
    if (declarationKind) {
      pendingBlock = declarationKind === 'input' ? 'inputBlock' : 'fieldType';
    }
    switch (token) {
      case '{':
        blocks.push(pendingBlock ?? 'fieldType');
        pendingBlock = undefined;
        argumentsStack.length = 0;
        break;
      case '}':
        blocks.pop();
        pendingBlock = undefined;
        argumentsStack.length = 0;
        break;
      case ';':
        pendingBlock = undefined;
        argumentsStack.length = 0;
        break;
      case '[':
        argumentsStack.push({
          close: ']',
          context: previous === 'bitset' || previous === '>' ? 'noSuggestions' : 'attribute',
        });
        break;
      case '(':
        argumentsStack.push({
          close: ')',
          context: beforePrevious === 'signal' || (thirdPrevious === 'signal' && beforePrevious === 'struct')
            ? 'typeArgument' : 'noSuggestions',
        });
        break;
      case '<':
        argumentsStack.push({
          close: '>',
          context: ['QString', 'QStringUtf8', 'qstring', 'qstringutf8'].includes(previous) ? 'noSuggestions' : 'typeArgument',
        });
        break;
      case ']':
      case ')':
      case '>':
        if (argumentsStack[argumentsStack.length - 1]?.close === token) argumentsStack.pop();
        break;
    }
    thirdPrevious = beforePrevious;
    beforePrevious = previous;
    previous = token;
  }

  const argument = argumentsStack[argumentsStack.length - 1];
  if (argument) return argument.context;
  if (/^\s*import\s+(?:table|singleton)\s+\w*$/.test(line)) return 'importComponent';
  if (/^\s*import\s+\w*$/.test(line)) return 'import';
  if (/^\s*(?:(?:public|internal)\s+)*(enum|flags)\s+[\w@]+\s*:\s*\w*$/.test(line)) return 'enumBase';
  if (blocks[blocks.length - 1] === 'inputBlock') return 'inputBlock';
  return blocks.length > 0 ? 'fieldType' : 'topLevel';
}

function positionKey(position: Position): string {
  return `${position.line}:${position.character}`;
}

/**
 * Get top-level keyword completions
 */
function getTopLevelCompletions(): CompletionItem[] {
  const locale = getCurrentLocale();
  const cached = topLevelCompletionCache.get(locale);
  if (cached) {
    return cached;
  }

  const fallback = locale === 'ko' ? 'QTN 키워드' : 'QTN keyword';
  const completions = TOP_LEVEL_KEYWORDS.map((keyword) => {
    const info = KEYWORD_MAP.get(keyword);
    return {
      label: keyword,
      kind: CompletionItemKind.Keyword,
      detail: info ? getDescription(info, locale) : fallback,
    };
  });

  topLevelCompletionCache.set(locale, completions);
  return completions;
}

/**
 * Get field type completions (primitives + quantum types + collections + user-defined)
 */
function getFieldTypeCompletions(projectModel: ProjectModel): CompletionItem[] {
  const locale = getCurrentLocale();
  const modifiers = FIELD_MODIFIER_KEYWORDS.map(keyword => {
    const info = KEYWORD_MAP.get(keyword);
    return {
      label: keyword,
      kind: CompletionItemKind.Keyword,
      detail: info ? getDescription(info, locale) : keyword,
    };
  });
  return [...modifiers, ...getTypeCompletions(projectModel)];
}

function getTypeCompletions(projectModel: ProjectModel): CompletionItem[] {
  const items: CompletionItem[] = [];
  const locale = getCurrentLocale();

  // Primitive types
  for (const type of PRIMITIVE_TYPES) {
    items.push({
      label: type.name,
      kind: CompletionItemKind.Struct,
      detail: getDescription(type, locale),
    });
  }

  // Quantum types
  for (const type of QUANTUM_TYPES) {
    items.push({
      label: type.name,
      kind: CompletionItemKind.Class,
      detail: getDescription(type, locale),
    });
  }

  // Collection types
  for (const type of COLLECTION_TYPES) {
    items.push({
      label: type.name,
      kind: CompletionItemKind.Class,
      detail: getDescription(type, locale),
    });
  }

  // User-defined types from symbol table
  const symbolTable = projectModel.getSymbolTable();
  for (const symbol of symbolTable.types.values()) {
    if ((symbol.source === 'user' || symbol.source === 'import') &&
        (symbol.kind === SymbolKind.Class || symbol.kind === SymbolKind.Struct || symbol.kind === SymbolKind.Enum)) {
      items.push({
        label: symbol.name,
        kind: symbolKindToCompletionItemKind(symbol.kind),
        detail: symbol.detail,
      });
    }
  }

  return items;
}

/**
 * Get attribute completions
 */
function getAttributeCompletions(): CompletionItem[] {
  const locale = getCurrentLocale();
  const cached = attributeCompletionCache.get(locale);
  if (cached) {
    return cached;
  }

  const completions = ATTRIBUTES.map((attr) => ({
    label: attr.name,
    kind: CompletionItemKind.Property,
    detail: getDescription(attr, locale),
  }));

  attributeCompletionCache.set(locale, completions);
  return completions;
}

/**
 * Get input block completions (field types + button)
 */
function getInputBlockCompletions(projectModel: ProjectModel): CompletionItem[] {
  const items = getFieldTypeCompletions(projectModel);
  const locale = getCurrentLocale();

  // Add 'button' special type
  for (const type of SPECIAL_TYPES) {
    if (type.name === 'button') {
      items.push({
        label: type.name,
        kind: CompletionItemKind.Keyword,
        detail: getDescription(type, locale),
      });
    }
  }

  return items;
}

/**
 * Get import sub-keyword completions
 */
function getImportCompletions(): CompletionItem[] {
  const locale = getCurrentLocale();
  const cached = importCompletionCache.get(locale);
  if (cached) {
    return cached;
  }

  const detail = locale === 'ko' ? 'import 하위 키워드' : 'Import sub-keyword';
  const completions = IMPORT_SUB_KEYWORDS.map((keyword) => ({
    label: keyword,
    kind: CompletionItemKind.Keyword,
    detail,
  }));

  importCompletionCache.set(locale, completions);
  return completions;
}

/**
 * Get enum base type completions (integer types only)
 */
function getEnumBaseCompletions(): CompletionItem[] {
  const locale = getCurrentLocale();
  const cached = enumBaseCompletionCache.get(locale);
  if (cached) {
    return cached;
  }

  const detail = locale === 'ko' ? 'enum 기본 타입용 정수 타입' : 'Integer type for enum base';
  const completions = ENUM_BASE_TYPES.map((type) => ({
    label: type,
    kind: CompletionItemKind.Struct,
    detail,
  }));

  enumBaseCompletionCache.set(locale, completions);
  return completions;
}

/**
 * Convert LSP SymbolKind to CompletionItemKind
 */
function symbolKindToCompletionItemKind(symbolKind: SymbolKind): CompletionItemKind {
  // Map common SymbolKind values to CompletionItemKind
  switch (symbolKind) {
    case SymbolKind.Class:
      return CompletionItemKind.Class;
    case SymbolKind.Struct:
      return CompletionItemKind.Struct;
    case SymbolKind.Enum:
      return CompletionItemKind.Enum;
    case SymbolKind.Event:
      return CompletionItemKind.Event;
    case SymbolKind.Function:
      return CompletionItemKind.Function;
    case SymbolKind.Interface:
      return CompletionItemKind.Interface;
    default:
      return CompletionItemKind.Class;
  }
}

function getCurrentLocale(): Locale {
  return getLocale() === 'ko' ? 'ko' : 'en';
}
