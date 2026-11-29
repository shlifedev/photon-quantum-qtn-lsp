import { Position } from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { collectTypeReferences, Definition, QtnDocument, SourceRange } from './ast.js';
import { getNameAtPosition, NameSelection } from './text-navigation.js';

export interface NamedReference {
  name: string;
  nameRange: SourceRange;
  terminalRange: SourceRange;
}

export function collectNamedReferences(definition: Definition): NamedReference[] {
  const references = collectTypeReferences(definition).map(reference => {
    const length = reference.name.slice(reference.name.lastIndexOf('.') + 1).length;
    const end = reference.nameRange.end;
    return {
      name: reference.name,
      nameRange: reference.nameRange,
      terminalRange: { start: { line: end.line, character: end.character - length }, end },
    };
  });
  if (definition.kind === 'event' && definition.parentName && definition.parentNameRange) {
    references.push({
      name: definition.parentName,
      nameRange: definition.parentNameRange,
      terminalRange: definition.parentNameRange,
    });
  }
  return references;
}

export interface NameOccurrence extends NameSelection {
  role: 'declaration' | 'reference' | 'member' | 'other';
}

/** Classify the selected token, including a cursor at its right edge. */
export function getNameOccurrence(
  document: TextDocument,
  position: Position,
  parsed: QtnDocument | undefined,
): NameOccurrence | null {
  const selection = getNameAtPosition(document, position);
  if (!selection) return null;
  const { name, tokenRange } = selection;

  for (const definition of parsed?.definitions ?? []) {
    if (!containsPosition(definition.range, tokenRange.start)) continue;

    if (collectNamedReferences(definition).some(reference => reference.name === name &&
      containsPosition(reference.nameRange, tokenRange.start))) {
      return { ...selection, role: 'reference' };
    }

    const anonymousBlock = definition.kind === 'input' || definition.kind === 'global';
    const declarationName = definition.name ?? (anonymousBlock ? definition.kind : undefined);
    const declarationRange = 'nameRange' in definition ? definition.nameRange : definition.range;
    if (declarationName === name && declarationRange && containsPosition(declarationRange, tokenRange.start) &&
      (!anonymousBlock || comparePositions(tokenRange.start, definition.range.start) === 0)) {
      return { ...selection, role: 'declaration' };
    }

    const members = 'fields' in definition ? definition.fields : definition.kind === 'signal' ? definition.parameters : [];
    if (members.some(member => member.name === name && containsPosition(member.range, tokenRange.start) &&
      comparePositions(tokenRange.start, member.typeRef.range.end) >= 0)) {
      return { ...selection, role: 'member' };
    }
    if ('enumMembers' in definition && definition.enumMembers.some(member => member.name === name &&
      containsPosition(member.range, tokenRange.start))) {
      return { ...selection, role: 'member' };
    }
  }
  return { ...selection, role: 'other' };
}

function comparePositions(a: Position, b: Position): number {
  return a.line - b.line || a.character - b.character;
}

function containsPosition(range: SourceRange, position: Position): boolean {
  return comparePositions(range.start, position) <= 0 && comparePositions(position, range.end) < 0;
}
