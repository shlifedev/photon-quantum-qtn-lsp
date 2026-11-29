import { TextDocument } from 'vscode-languageserver-textdocument';
import { normalizeUri } from './uri-utils.js';

export interface DocumentLookup {
  get(uri: string): TextDocument | undefined;
}

/** TextDocuments keeps the client's URI spelling, while the index normalizes it. */
export function createDocumentLookup(documents: DocumentLookup & { all(): TextDocument[] }): DocumentLookup {
  return {
    get(uri) {
      const direct = documents.get(uri);
      if (direct) return direct;
      const normalized = normalizeUri(uri);
      return documents.all().find(document => normalizeUri(document.uri) === normalized);
    },
  };
}
