// Runs the site in a separate headless Chrome (own temporary profile) and exposes a small page object. No packages needed.
const { spawn } = require('child_process');
const fs = require('fs'),
  http = require('http'),
  os = require('os'),
  path = require('path');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
};
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// control.download: 'pause' sends only half of the engine and keeps the connection open.
// control.disconnect() then cuts it. control.downloads counts how often the engine was asked for.
function serve(root, control = {}) {
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (
      !file.startsWith(path.resolve(root)) ||
      !fs.existsSync(file) ||
      fs.statSync(file).isDirectory()
    )
      return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'text/plain' });
    if (file.endsWith('.wasm')) control.downloads = (control.downloads || 0) + 1;
    if (control.download && file.endsWith('.wasm')) {
      const half = fs.readFileSync(file).subarray(0, fs.statSync(file).size / 2);
      res.write(half);
      control.disconnect = () => res.destroy();
      return;
    }
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

function findChrome() {
  const list = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  const found = list.find((f) => f && fs.existsSync(f));
  if (!found) throw Error('Chrome not found. Set CHROME_PATH.');
  return found;
}

async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-test-'));
  const chrome = spawn(
    findChrome(),
    [
      '--headless=new',
      '--remote-debugging-port=0',
      '--user-data-dir=' + profile,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--hide-scrollbars',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (
    let i = 0;
    !fs.existsSync(portFile) || fs.readFileSync(portFile, 'utf8').split('\n').length < 2;
    i++
  ) {
    if (i > 150) throw Error('Chrome did not start');
    await wait(100);
  }
  const [port, route] = fs.readFileSync(portFile, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${route}`);
  await new Promise((ok, no) => {
    ws.onopen = ok;
    ws.onerror = no;
  });
  let id = 0;
  const waiting = new Map(),
    listeners = new Set();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      m.error ? w.no(Error(m.error.message)) : w.ok(m.result);
    } else for (const l of listeners) l(m);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((ok, no) => {
      waiting.set(++id, { ok, no });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  async function newPage(
    base,
    { real = false, size = [1440, 800], saved, blocked = false, extraOpenings = false } = {},
  ) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', {
      url: 'about:blank',
      browserContextId,
    });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const cdp = (m, p) => send(m, p, sessionId);
    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Network.enable');
    await cdp('Network.setBlockedURLs', {
      urls: ['*fonts.googleapis.com*', '*fonts.gstatic.com*'],
    });
    await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
    const helpers = fs.readFileSync(path.join(__dirname, 'page-helpers.js'), 'utf8');
    const store =
      saved === undefined
        ? ''
        : `if(!sessionStorage.seeded){sessionStorage.seeded=1;localStorage.setItem('sicilian',${JSON.stringify(typeof saved === 'string' ? saved : JSON.stringify(saved))})}\n`;
    await cdp('Page.addScriptToEvaluateOnNewDocument', {
      source: `if(location.href!=='about:blank'){window.__REAL_ENGINE=${real};window.__BLOCK_STORAGE=${blocked};window.__EXTRA_OPENINGS=${extraOpenings};${store}${helpers}}`,
    });
    const page = {
      steps: [],
      cdp,
      async run(fn, ...args) {
        const r = await cdp('Runtime.evaluate', {
          expression: `(${fn})(...${JSON.stringify(args)})`,
          awaitPromise: true,
          returnByValue: true,
        });
        if (r.exceptionDetails)
          throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      async load(action) {
        const loaded = new Promise((ok) => {
          const l = (m) => {
            if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') {
              listeners.delete(l);
              ok();
            }
          };
          listeners.add(l);
        });
        await action();
        await loaded;
        if (!real) await page.run(() => __T.settle());
      },
      open: (hash = '') => page.load(() => cdp('Page.navigate', { url: base + hash })),
      reload: () => page.load(() => cdp('Page.reload')),
      resize: (w, h) =>
        cdp('Emulation.setDeviceMetricsOverride', {
          width: w,
          height: h,
          deviceScaleFactor: 1,
          mobile: false,
        }),
      async snap(label) {
        page.steps.push({ label, ...(await page.run(() => __T.snap())) });
      },
      note(label, value) {
        page.steps.push({ label, value });
      },
      click: (s) => page.run((s) => __T.click(s), s),
      move: (u) => page.run((u) => __T.moves(u), u),
      go: (h) => page.run((h) => __T.go(h), h),
      key: (k) => page.run((k) => __T.key(k), k),
      async mouse(type, square, off = 0) {
        const p = await page.run((s) => {
          const r = document.querySelector(`#board [data-s=${s}]`).getBoundingClientRect();
          return [r.x + r.width / 2, r.y + r.height / 2];
        }, square);
        await cdp('Input.dispatchMouseEvent', {
          type,
          x: p[0] + off,
          y: p[1],
          button: 'left',
          buttons: type === 'mouseReleased' ? 0 : 1,
          clickCount: 1,
        });
      },
      settle: () => page.run(() => __T.settle()),
      async shot(file) {
        await wait(250);
        const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, Buffer.from(data, 'base64'));
      },
      close: () => send('Target.disposeBrowserContext', { browserContextId }),
    };
    await page.resize(...size);
    return page;
  }
  async function close() {
    const gone = new Promise((ok) => chrome.once('exit', ok));
    await send('Browser.close').catch(() => {});
    await Promise.race([gone, wait(4000)]);
    if (chrome.exitCode === null) chrome.kill();
    await wait(300);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return { newPage, close };
}
module.exports = { serve, launch, wait };
