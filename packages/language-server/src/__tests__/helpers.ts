// Shared test setup for handler unit tests.
//
// completion/hover/definition read the document text from the LSP TextDocuments
// manager (not from ProjectModel), so handlers need both: a ProjectModel that
// owns the parsed symbols and a `documents` stub that returns the open document.

import type { Position } from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { ProjectModel } from '../project-model.js';
import { createDocumentLookup, DocumentLookup } from '../document-lookup.js';

export interface Fixture {
  projectModel: ProjectModel;
  documents: DocumentLookup;
  uri: string;
}

export function setupDocument(source: string, uri = 'test://test.qtn'): Fixture {
  const projectModel = new ProjectModel();
  projectModel.updateDocument(uri, source);

  const doc = TextDocument.create(uri, 'qtn', 1, source);
  const documents = createDocumentLookup({
    get: (u: string) => (u === uri ? doc : undefined),
    all: () => [doc],
  });

  return { projectModel, documents, uri };
}

export function pos(line: number, character: number): Position {
  return { line, character };
}
