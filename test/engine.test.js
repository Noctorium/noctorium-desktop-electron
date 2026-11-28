const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { READY, findEngine, freePort, startEngine, stopEngine } = require('../src/engine');

test('the ready line gives the address, and nothing else is taken for one', () => {
  assert.strictEqual('x\nNOCTORIUM_READY http://127.0.0.1:7391/?key=abc\n'.match(READY)[1], 'http://127.0.0.1:7391/?key=abc');
  assert.strictEqual('NOCTORIUM_READY http://192.168.1.4:7391/?key=abc'.match(READY), null);
});

test('the engine is NOCTORIUM_CLI, then the packaged one, then the installed CLI', () => {
  assert.strictEqual(findEngine({ env: { NOCTORIUM_CLI: '/x/noctorium' }, resources: '/r' }), '/x/noctorium');
  const packaged = path.join('/r', 'engine', 'bin', 'noctorium');
  assert.strictEqual(findEngine({ env: {}, resources: '/r', platform: 'linux', exists: (p) => p === packaged }), packaged);
  assert.strictEqual(findEngine({ env: {}, resources: '/r', platform: 'win32', exists: () => false }), 'noctorium.exe');
});

test('a free port is one', async () => {
  const port = await freePort();
  assert.ok(port > 0 && port < 65536);
});

/** A stand-in engine: a Node script that prints the ready line and waits for its stdin to close. */
function fakeEngine(body) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'noctorium-fake-'));
  const script = path.join(folder, 'engine.js');
  fs.writeFileSync(script, body);
  if (process.platform === 'win32') {
    const launcher = path.join(folder, 'noctorium.cmd');
    fs.writeFileSync(launcher, `@"${process.execPath}" "${script}" %*\r\n`);
    return launcher;
  }
  const launcher = path.join(folder, 'noctorium');
  fs.writeFileSync(launcher, `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`, { mode: 0o755 });
  return launcher;
}

test('the engine is started, its address read, and it stops when told', async () => {
  const launcher = fakeEngine(`
    const port = process.argv[process.argv.indexOf('--port') + 1];
    console.log('starting'); console.log('NOCTORIUM_READY http://127.0.0.1:' + port + '/?key=k');
    process.stdin.resume(); process.stdin.on('end', () => process.exit(0));
  `);
  const { address, child } = await startEngine({ launcher, timeoutMs: 20_000 });
  assert.match(address, /^http:\/\/127\.0\.0\.1:\d+\/\?key=k$/);
  const exited = new Promise((resolve) => child.on('exit', resolve));
  stopEngine(child, 2000);
  await exited;
});

test('an engine that stops before it is ready says so', async () => {
  const launcher = fakeEngine(`console.error('no Java here'); process.exit(3);`);
  await assert.rejects(startEngine({ launcher, timeoutMs: 20_000 }), /stopped before it was ready \(exit 3\)[\s\S]*no Java here/);
});

test('an engine that is not there says how to get one', async () => {
  await assert.rejects(startEngine({ launcher: path.join(os.tmpdir(), 'no-such-noctorium-engine'), timeoutMs: 5000 }), /not found|could not start|stopped/);
});
