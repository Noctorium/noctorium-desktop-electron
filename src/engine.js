// Noctorium's Kotlin engine -- the Noctorium CLI's `noctorium web --shell` -- found, started and stopped.
//
// The engine is the whole player: every service, sign-in, the queue, downloads, Connect, the equaliser, the account.
// It serves the full player's page on this computer only, behind a key, and this window shows that page. Kept apart
// from Electron so the tests can run it with plain Node.

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

/** The engine's ready line: the address, with its key, the window opens. */
const READY = /^NOCTORIUM_READY (http:\/\/127\.0\.0\.1:\d+\/\S*)$/m;

/**
 * Where the engine is, first found wins:
 *   NOCTORIUM_CLI, a launcher named outright (for a CLI built from source);
 *   the engine packaged with this app, in its resources;
 *   a Noctorium CLI installed on this computer, on the PATH.
 */
function findEngine({ env = process.env, resources = process.resourcesPath, platform = process.platform, exists = fs.existsSync } = {}) {
  if (env.NOCTORIUM_CLI) return env.NOCTORIUM_CLI;
  const launcher = platform === 'win32' ? ['noctorium.exe'] : ['bin', 'noctorium'];
  for (const folder of [resources && path.join(resources, 'engine'), path.join(__dirname, '..', 'engine')]) {
    if (folder && exists(path.join(folder, ...launcher))) return path.join(folder, ...launcher);
  }
  return platform === 'win32' ? 'noctorium.exe' : 'noctorium';
}

/** A port nothing is listening on, from the system. */
function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/**
 * Starts the engine and resolves with its address once it says it is ready, or rejects with why not: it could not
 * be started, it stopped, or it said nothing for [timeoutMs].
 */
async function startEngine({ launcher = findEngine(), timeoutMs = 180_000, onLine = () => {} } = {}) {
  const port = await freePort();
  // A .bat or .cmd needs a shell on Windows; nothing the listener typed is in the arguments.
  const child = spawn(launcher, ['web', '--shell', '--port', String(port)], {
    windowsHide: true,
    shell: /\.(bat|cmd)$/i.test(launcher),
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let said = '';
  const address = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Noctorium's engine said nothing for ${timeoutMs / 1000} seconds.`)), timeoutMs);
    const hear = (chunk) => {
      const text = chunk.toString();
      said = (said + text).slice(-4000);
      text.split(/\r?\n/).filter(Boolean).forEach(onLine);
      const ready = said.match(READY);
      if (ready) {
        clearTimeout(timer);
        resolve(ready[1]);
      }
    };
    child.stdout.on('data', hear);
    child.stderr.on('data', hear);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(new Error(error.code === 'ENOENT'
        ? 'Noctorium\'s engine was not found. Install the Noctorium CLI, or set NOCTORIUM_CLI to its launcher.'
        : `Noctorium's engine could not start: ${error.message}`));
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Noctorium's engine stopped before it was ready (exit ${code}).\n${said.slice(-800)}`));
    });
  });
  return { address, child };
}

/** Stops the engine: its stdin closing is its signal, and a kill follows if it has not gone in a few seconds. */
function stopEngine(child, graceMs = 5000) {
  if (!child || child.exitCode !== null) return;
  try { child.stdin.end(); } catch { /* already closed */ }
  setTimeout(() => { if (child.exitCode === null) child.kill(); }, graceMs).unref();
}

module.exports = { READY, findEngine, freePort, startEngine, stopEngine };
