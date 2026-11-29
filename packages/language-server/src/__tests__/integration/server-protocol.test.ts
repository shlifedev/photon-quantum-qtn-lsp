// LSP protocol integration test.
//
// This spawns the *real* compiled server (out/server.js) and drives it over the
// JSON-RPC wire exactly the way every IDE does:
//   VSCode  → extension.ts          spawns `node server.js --stdio`
//   VS 2022 → QtnLanguageClient.cs  spawns `node server.js --stdio`
//   Rider   → QtnLspServerSupportProvider.kt spawns `node server.js --stdio`
//
// So a green run here means the shared artifact all three IDEs bundle answers
// initialize / didOpen / completion / hover / definition / documentSymbol /
// workspaceSymbol correctly — the integration contract, validated once.

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { ProtocolConnection } from 'vscode-languageserver-protocol/node';
import { createServerSession, completionLabels } from './server-session.js';
import {
  DidOpenTextDocumentNotification,
  CompletionRequest,
  HoverRequest,
  DefinitionRequest,
  DocumentSymbolRequest,
  WorkspaceSymbolRequest,
  PublishDiagnosticsNotification,
  type PublishDiagnosticsParams,
  type Hover,
  type Location,
  type DocumentSymbol,
  type SymbolInformation,
} from 'vscode-languageserver-protocol';

const DOC_URI = 'file:///virtual/test.qtn';
const SOURCE = `enum WeaponType { Sword, Bow }

component Player {
  FP Health;
  WeaponType Weapon;
}

signal OnHit(EntityRef target);
`;
// Line index reference (0-based):
// 0: enum WeaponType { Sword, Bow }
// 2: component Player {
// 3:   FP Health;
// 4:   WeaponType Weapon;
// 7: signal OnHit(EntityRef target);

let session: ReturnType<typeof createServerSession>;
let connection: ProtocolConnection;

beforeAll(async () => {
  session = createServerSession();
  connection = session.connection;
  const init = await session.initialize({
    processId: process.pid,
    rootUri: null,
    capabilities: {},
    initializationOptions: { locale: 123 }, // Malformed client options must not crash initialization.
    workspaceFolders: null,
  });
  // Sanity: the server advertises the providers the IDEs rely on.
  expect(init.capabilities.completionProvider).toBeTruthy();
  expect(init.capabilities.completionProvider).toMatchObject({
    triggerCharacters: expect.arrayContaining(['.', '[', '#', 'c', 'F', '_']),
  });
  expect(init.capabilities.definitionProvider).toBeTruthy();
  expect(init.capabilities.hoverProvider).toBeTruthy();

  connection.sendNotification(DidOpenTextDocumentNotification.type, {
    textDocument: { uri: DOC_URI, languageId: 'qtn', version: 1, text: SOURCE },
  });
});

afterAll(async () => {
  await session?.stop();
});

describe('LSP protocol (real server.js over stdio)', () => {
  it('completes top-level keywords on a blank line', async () => {
    const result = await connection.sendRequest(CompletionRequest.type, {
      textDocument: { uri: DOC_URI },
      position: { line: 1, character: 0 },
    });
    const labels = completionLabels(result);
    expect(labels).toEqual(expect.arrayContaining(['component', 'struct', 'enum']));
  });

  it('completes types (builtin + user-defined) in field position', async () => {
    const result = await connection.sendRequest(CompletionRequest.type, {
      textDocument: { uri: DOC_URI },
      position: { line: 3, character: 2 },
    });
    const labels = completionLabels(result);
    expect(labels).toEqual(expect.arrayContaining(['FP', 'WeaponType']));
  });

  it('returns hover markdown for a user-defined type', async () => {
    const hover = (await connection.sendRequest(HoverRequest.type, {
      textDocument: { uri: DOC_URI },
      position: { line: 4, character: 4 },
    })) as Hover | null;
    expect(hover).not.toBeNull();
    const value = (hover!.contents as { value: string }).value;
    // Resolved to the user symbol — hover cites the declaring file.
    expect(value).toContain('test.qtn');
  });

  it('returns hover markdown for a builtin type', async () => {
    const hover = (await connection.sendRequest(HoverRequest.type, {
      textDocument: { uri: DOC_URI },
      position: { line: 3, character: 2 },
    })) as Hover | null;
    expect(hover).not.toBeNull();
    expect((hover!.contents as { value: string }).value).toContain('FP');
  });

  it('resolves go-to-definition for a user-defined type reference', async () => {
    const def = (await connection.sendRequest(DefinitionRequest.type, {
      textDocument: { uri: DOC_URI },
      position: { line: 4, character: 4 },
    })) as Location | null;
    expect(def).not.toBeNull();
    const loc = Array.isArray(def) ? def[0] : def!;
    expect(loc.uri).toBe(DOC_URI);
    // WeaponType is declared on line 0.
    expect(loc.range.start.line).toBe(0);
  });

  it('returns no definition for a builtin type', async () => {
    const def = await connection.sendRequest(DefinitionRequest.type, {
      textDocument: { uri: DOC_URI },
      position: { line: 3, character: 2 },
    });
    expect(def == null || (Array.isArray(def) && def.length === 0)).toBe(true);
  });

  it('returns a hierarchical document outline', async () => {
    const symbols = (await connection.sendRequest(DocumentSymbolRequest.type, {
      textDocument: { uri: DOC_URI },
    })) as DocumentSymbol[];
    const names = symbols.map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(['WeaponType', 'Player', 'OnHit']));

    const player = symbols.find((s) => s.name === 'Player');
    expect(player?.children?.map((c) => c.name)).toEqual(
      expect.arrayContaining(['Health', 'Weapon']),
    );
  });

  it('finds symbols via fuzzy workspace search', async () => {
    const results = (await connection.sendRequest(WorkspaceSymbolRequest.type, {
      query: 'Weapon',
    })) as SymbolInformation[];
    expect(results.map((s) => s.name)).toContain('WeaponType');
  });

  it('does not publish diagnostics (feature removed by design)', async () => {
    const BROKEN_URI = 'file:///virtual/broken.qtn';
    const published: PublishDiagnosticsParams[] = [];
    connection.onNotification(PublishDiagnosticsNotification.type, (params) => {
      published.push(params);
    });

    // 오진단 소음 때문에 진단 발행을 제거했다 — 깨진 문서를 열어도 아무것도 오지 않아야 한다
    connection.sendNotification(DidOpenTextDocumentNotification.type, {
      textDocument: {
        uri: BROKEN_URI,
        languageId: 'qtn',
        version: 1,
        text: 'component Broken {\n  MissingType Health;\n',
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(published).toEqual([]);
  });
});


describe('Partial declaration protocol response', () => {
  it('returns every definition site over the wire', async () => {
    for (const [uri, text] of [
      ['file:///virtual/parts-a.qtn', 'component SharedPlayer { FP Health; }'],
      ['file:///virtual/parts-b.qtn', 'component SharedPlayer { int Ammo; }'],
      ['file:///virtual/parts-use.qtn', 'struct Uses { SharedPlayer Player; }'],
    ]) {
      await connection.sendNotification(DidOpenTextDocumentNotification.type, {
        textDocument: { uri, languageId: 'qtn', version: 1, text },
      });
    }
    const definitions = await connection.sendRequest(DefinitionRequest.type, {
      textDocument: { uri: 'file:///virtual/parts-use.qtn' },
      position: { line: 0, character: 18 },
    });
    expect(definitions).toEqual([
      { uri: 'file:///virtual/parts-a.qtn', range: { start: { line: 0, character: 10 }, end: { line: 0, character: 22 } } },
      { uri: 'file:///virtual/parts-b.qtn', range: { start: { line: 0, character: 10 }, end: { line: 0, character: 22 } } },
    ]);
  });
});

describe('Quantum 3.1 protocol behavior', () => {
  it('preserves declarations and navigates struct-signal parameters', async () => {
    const uri = 'file:///virtual/quantum31.qtn';
    const text = [
      '#pragma module Combat',
      'internal struct Damage { FP Amount; }',
      'table component Health {',
      '#ifdef SHIELD',
      '  private GameTimer Cooldown;',
      '#else',
      '  public FP Shield;',
      '#endif',
      '  Damage Last;',
      '}',
      'signal struct OnDamage(Damage value);',
    ].join('\n');
    await connection.sendNotification(DidOpenTextDocumentNotification.type, {
      textDocument: { uri, languageId: 'qtn', version: 1, text },
    });
    const symbols = await connection.sendRequest(DocumentSymbolRequest.type, { textDocument: { uri } });
    expect(symbols).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Health', children: [
        expect.objectContaining({ name: 'Cooldown' }),
        expect.objectContaining({ name: 'Shield' }),
        expect.objectContaining({ name: 'Last' }),
      ] }),
      expect.objectContaining({ name: 'OnDamage' }),
    ]));
    const completion = await connection.sendRequest(CompletionRequest.type, { textDocument: { uri }, position: { line: 4, character: 2 } });
    expect(completionLabels(completion)).toEqual(expect.arrayContaining(['GameTimer', 'CharacterJoint3D', 'EntityGroup']));
    const hover = await connection.sendRequest(HoverRequest.type, { textDocument: { uri }, position: { line: 4, character: 12 } });
    expect(JSON.stringify(hover)).toContain('Quantum.GameTimer');
    const definition = await connection.sendRequest(DefinitionRequest.type, { textDocument: { uri }, position: { line: 10, character: 24 } });
    expect(definition).toMatchObject({ uri, range: { start: { line: 1, character: 16 }, end: { line: 1, character: 22 } } });
  });
});
