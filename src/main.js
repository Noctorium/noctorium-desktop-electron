// Noctorium Electron: the full Noctorium player in a window of its own, on Noctorium's Kotlin engine.
//
// The window shows a loading page while the engine starts, then the player's page the engine serves. Links out go
// to the browser; closing the window stops the engine; a second launch brings the first window forward.

const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('node:path');
const { startEngine, stopEngine } = require('./engine');

let window = null;
let engine = null;
let quitting = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.whenReady().then(open);
}

async function open() {
  Menu.setApplicationMenu(null);
  window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 720,
    minHeight: 520,
    title: 'Noctorium',
    backgroundColor: '#000000',
    icon: path.join(__dirname, '..', 'noctorium.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // The music plays in the page: a window in the background must not be slowed.
      backgroundThrottling: false,
    },
  });
  window.loadFile(path.join(__dirname, 'loading.html'));

  // Anything that would open a new window -- a service's page, a link in the notes -- opens in the browser.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!engine || url.startsWith(new URL(engine.address).origin) || url.startsWith('file:')) return;
    event.preventDefault();
    if (/^https?:/.test(url)) shell.openExternal(url);
  });
  window.on('closed', () => { window = null; });

  await run();
}

/** Starts the engine and shows its page; on failure, says why on the loading page, which offers to try again. */
async function run() {
  try {
    engine = await startEngine();
    engine.child.on('exit', (code) => {
      if (!quitting && window) failed(new Error(`Noctorium's engine stopped (exit ${code}).`));
    });
    await window?.loadURL(engine.address);
    if (process.env.NOCTORIUM_SCREENSHOT) screenshot(process.env.NOCTORIUM_SCREENSHOT);
  } catch (error) {
    failed(error);
  }
}

/** A picture of the window once the player has drawn itself, then quits: NOCTORIUM_SCREENSHOT=<file.png>. */
function screenshot(file) {
  setTimeout(async () => {
    const image = await window.webContents.capturePage();
    require('node:fs').writeFileSync(file, image.toPNG());
    app.quit();
  }, Number(process.env.NOCTORIUM_SCREENSHOT_AFTER_MS || 6000));
}

function failed(error) {
  if (!window) return;
  const query = new URLSearchParams({ problem: error.message });
  window.loadFile(path.join(__dirname, 'loading.html'), { search: query.toString() });
}

app.on('before-quit', () => {
  quitting = true;
  stopEngine(engine?.child);
});
app.on('window-all-closed', () => app.quit());

// The loading page's "Try again".
app.on('web-contents-created', (_, contents) => {
  contents.on('did-navigate', (_e, url) => {
    if (url.includes('loading.html') && url.includes('retry=1')) {
      stopEngine(engine?.child);
      engine = null;
      window?.loadFile(path.join(__dirname, 'loading.html'));
      run();
    }
  });
});
