import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  createProtocolConnection,
  StreamMessageReader,
  StreamMessageWriter,
  type ProtocolConnection,
} from 'vscode-languageserver-protocol/node';
import {
  ExitNotification,
  InitializedNotification,
  InitializeRequest,
  ShutdownRequest,
  type CompletionItem,
  type CompletionList,
  type InitializeParams,
} from 'vscode-languageserver-protocol';

const compiledServer = fileURLToPath(new URL('../../../out/server.js', import.meta.url));

export function createServerSession(configure?: (connection: ProtocolConnection) => void) {
  const server = process.env.QTN_TEST_SERVER ?? compiledServer;
  const child = spawn(process.execPath, [server, '--stdio'], { stdio: 'pipe' });
  let stderr = '';
  let spawnError: Error | undefined;
  child.stderr.on('data', data => { stderr = (stderr + data).slice(-8192); });
  child.on('error', error => { spawnError = error; });
  // The process may close stdin before the queued exit notification is written.
  child.stdin.on('error', () => {});
  const closed = new Promise<void>(resolve => child.once('close', () => resolve()));
  const connection = createProtocolConnection(
    new StreamMessageReader(child.stdout),
    new StreamMessageWriter(child.stdin),
  );
  configure?.(connection);
  connection.listen();

  return {
    child,
    connection,
    async initialize(params: InitializeParams) {
      try {
        const result = await withTimeout(Promise.race([
          connection.sendRequest(InitializeRequest.type, params),
          closed.then(() => { throw spawnError ?? new Error(`Server exited before initialization (${child.exitCode})`); }),
        ]), 10_000);
        await connection.sendNotification(InitializedNotification.type, {});
        return result;
      } catch (error) {
        throw new Error(`${error instanceof Error ? error.message : String(error)}\nServer stderr: ${stderr}`);
      }
    },
    async stop() {
      try {
        if (child.exitCode === null && child.signalCode === null) {
          await withTimeout(connection.sendRequest(ShutdownRequest.type, undefined), 2000);
          await connection.sendNotification(ExitNotification.type);
          await withTimeout(closed, 2000);
        }
      } finally {
        connection.dispose();
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        await withTimeout(closed, 2000);
      }
    },
  };
}

export function completionLabels(result: CompletionItem[] | CompletionList | null): string[] {
  return (Array.isArray(result) ? result : result?.items ?? []).map(item => item.label);
}

async function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Server session timed out')), milliseconds); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
