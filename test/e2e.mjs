// End-to-end test in a real Chrome with a fake microphone. No dependencies; needs Node 22+ and Chrome.
//   node test/e2e.mjs [folder for screenshots]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SCREENSHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// One second: 0.3 s silence, then a tone rising in pitch and volume, so forward and backward differ.
function toneWav() {
  const rate = 48000;
  const wav = Buffer.alloc(44 + rate * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + rate * 2, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(rate * 2, 40);
  for (let i = rate * 0.3; i < rate; i++) {
    const t = i / rate;
    wav.writeInt16LE(Math.round(Math.sin(2 * Math.PI * (200 + 600 * t) * t) * 20000 * t), 44 + i * 2);
  }
  return wav;
}

function serve() {
  const server = createServer(async (request, response) => {
    const name = request.url === '/' ? 'index.html' : request.url.slice(1);
    try {
      const body = await readFile(path.join(ROOT, name));
      response.writeHead(200, { 'Content-Type': TYPES[path.extname(name)] ?? 'text/plain' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  return new Promise(resolve => server.listen(0, 'localhost', () => resolve(server)));
}

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise(resolve => { socket.onopen = resolve; });
  const pending = new Map();
  const events = [];
  let nextId = 1;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) pending.get(message.id)(message);
    else events.push(message);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, m => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    socket.send(JSON.stringify({ id, method, params }));
  });
  return { send, events, close: () => socket.close() };
}

async function launch(profile, wav) {
  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--lang=de',
    '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`,
    // The sandboxed audio process may not read the test sound and would record silence.
    '--disable-features=AudioServiceSandbox',
    '--mute-audio', 'about:blank',
  ]);
  const port = await new Promise(resolve => {
    chrome.stderr.on('data', data => { const m = /127\.0\.0\.1:(\d+)/.exec(data); if (m) resolve(m[1]); });
  });
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = await connect(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  for (const domain of ['Page', 'Runtime', 'Network', 'Log']) await page.send(`${domain}.enable`);
  return { chrome, page };
}

// Notes every played buffer and its speed, without the app knowing.
const SPY = `
  window.played = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function () { played.push(this); start.call(this); };`;

function appDriver({ send }) {
  const run = async expression => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const mouse = async (type, selector) => {
    const [x, y] = await run(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  };
  const statusText = () => run(`document.getElementById('status').textContent`);
  const waitForStatus = async (pattern, timeout = 4000) => {
    for (let waited = 0; waited < timeout; waited += 50) {
      if (pattern.test(await statusText())) return;
      await sleep(50);
    }
    assert.fail(`status is "${await statusText()}", expected ${pattern}`);
  };
  return {
    run, waitForStatus,
    press: () => mouse('mousePressed', '#mic'),
    release: () => mouse('mouseReleased', '#mic'),
    click: async selector => { await mouse('mousePressed', selector); await mouse('mouseReleased', selector); },
    open: async url => { await send('Page.navigate', { url }); await sleep(800); },
    screenshot: async name => {
      if (!SCREENSHOTS) return;
      const { data } = await send('Page.captureScreenshot');
      await writeFile(path.join(SCREENSHOTS, `${name}.png`), Buffer.from(data, 'base64'));
    },
  };
}

const profile = await mkdtemp(path.join(tmpdir(), 'rueckwaerts-'));
const wav = path.join(profile, 'tone.wav');
await writeFile(wav, toneWav());
const server = await serve();
const address = `http://localhost:${server.address().port}/`;
const { chrome, page } = await launch(profile, wav);
const app = appDriver(page);
const { run } = app;

const check = async (name, body) => { await body(); console.log(`ok  ${name}`); };
const disabled = () => run(`document.getElementById('play').disabled`);
const record = async seconds => {
  await app.press();
  await app.waitForStatus(/Sprich jetzt/);
  await sleep(seconds * 1000);
  await app.release();
};

try {
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: SPY });
  const { userAgent } = await page.send('Browser.getVersion');
  await page.send('Emulation.setUserAgentOverride', { userAgent, acceptLanguage: 'de-DE' });
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await app.open(address);

  await check('starts empty, playback disabled', async () => {
    assert.equal(await disabled(), true);
    await app.screenshot('start');
  });

  await check('a short tap is explained', async () => {
    await app.press();
    await app.release();
    await app.waitForStatus(/bereit|zu kurz/);
    assert.equal(await disabled(), true);
  });

  await check('records while held, then offers playback', async () => {
    await app.press();
    await app.waitForStatus(/Sprich jetzt/);
    await sleep(1700);
    await app.screenshot('recording');
    await app.release();
    await app.waitForStatus(/Fertig/);
    assert.equal(await disabled(), false);
    await app.screenshot('ready');
  });

  await check('plays backward by itself after the release', async () => {
    assert.equal(await run(`played.length`), 1);
    assert.equal(await run(`played[0].context.state`), 'running');
    assert.equal(await run(`played[0].buffer === clip.backward`), true);
  });

  await check('switching the direction plays the exact reverse', async () => {
    await app.click('[data-direction=forward]');
    assert.equal(await run(`played.length`), 2);
    const result = await run(`(() => {
      const [back, forth] = played.map(s => s.buffer.getChannelData(0));
      return { length: forth.length, seconds: played[0].buffer.duration, mirrored: back.every((s, i) => s === forth[forth.length - 1 - i]), same: back.every((s, i) => s === forth[i]) };
    })()`);
    assert.ok(result.mirrored && !result.same && result.length > 0, JSON.stringify(result));
    assert.ok(result.seconds > 1 && result.seconds < 2.2, `${result.seconds} s`);
  });

  await check('the slider changes the speed while playing', async () => {
    await run(`speed.value = 1; speed.dispatchEvent(new Event('input'))`);
    assert.equal(await run(`played.at(-1).playbackRate.value`), 2);
    assert.equal(await run(`document.getElementById('speed-value').textContent`), '2,00×');
    await run(`speed.value = -1; speed.dispatchEvent(new Event('input'))`);
    await app.click('[data-direction=backward]');
    assert.equal(await run(`played.at(-1).playbackRate.value`), 0.5);
    await app.screenshot('playing');
  });

  await check('the play button stops and plays again', async () => {
    const label = () => run(`document.querySelector('#play span').textContent`);
    assert.equal(await label(), 'Stopp');
    await app.click('#play');
    assert.equal(await label(), 'Abspielen');
    const before = await run(`played.length`);
    await app.click('#play');
    assert.equal(await run(`played.length`), before + 1);
    assert.equal(await label(), 'Stopp');
  });

  await check('works with the keyboard', async () => {
    await run(`mic.focus()`);
    const key = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 };
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key });
    await app.waitForStatus(/Sprich jetzt/);
    await sleep(900);
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
    await app.waitForStatus(/Fertig/);
  });

  await check('a failed take keeps the previous recording', async () => {
    await run(`closeMicrophone()`);
    await run(`navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('', 'NotAllowedError'); }`);
    await app.press();
    await app.waitForStatus(/Kein Zugriff/);
    await app.release();
    assert.equal(await disabled(), false);
    await app.screenshot('denied');
  });

  await check('a permission prompt interrupts only the first press', async () => {
    await app.open(address);
    await run(`{
      const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      window.prompts = 0;
      navigator.mediaDevices.getUserMedia = async constraints => {
        prompts++;
        await new Promise(resolve => setTimeout(resolve, 600));    // the person reads and clicks "Allow"
        return window.stream = await get(constraints);
      };
    }`);
    await app.press();
    await app.release();
    await app.waitForStatus(/bereit/);
    for (let i = 0; i < 2; i++) {
      await record(0.8);
      await app.waitForStatus(/Fertig/);
    }
    assert.equal(await run(`prompts`), 1);
  });

  await check('keeps recording for a moment after the release', async () => {
    const blobSeconds = await run(`new Promise(resolve => {
      const prepare = prepareClip;
      prepareClip = async blob => {
        prepareClip = prepare;
        const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await blob.arrayBuffer());
        resolve(sound.duration);
        return prepare(blob);
      };
      startTake().then(() => setTimeout(releaseTake, 1000));
    })`);
    assert.ok(blobSeconds > 1.15 && blobSeconds < 1.6, `${blobSeconds} s`);
    await app.waitForStatus(/Fertig/);
  });

  await check('stops by itself after 15 s', async () => {
    await app.press();
    await app.waitForStatus(/Nach 15 s ist Schluss/, 18000);
    await app.release();
    assert.equal(await disabled(), false);
  });

  await check('turns the microphone off when the page is left', async () => {
    const trackState = () => run(`stream.getTracks()[0].readyState`);
    assert.equal(await trackState(), 'live');
    await run(`Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden`);
    assert.equal(await trackState(), 'ended');
  });

  await check('stores nothing and sends nothing', async () => {
    assert.deepEqual(await run(`Promise.all([localStorage.length, sessionStorage.length, document.cookie, indexedDB.databases().then(d => d.length)])`), [0, 0, '', 0]);
    const requests = page.events.filter(e => e.method === 'Network.requestWillBeSent').map(e => e.params.request);
    assert.ok(requests.length > 0);
    for (const { url, method } of requests) assert.ok(method === 'GET' && (url.startsWith(address) || url.startsWith('data:')), `${method} ${url}`);
  });

  await check('switches to English', async () => {
    await app.click('[data-lang=en]');
    assert.equal(await run(`document.querySelector('[data-direction=backward]').textContent`), 'Backward');
    await app.screenshot('english');
  });

  await check('runs offline after the first visit', async () => {
    await run(`navigator.serviceWorker.ready.then(() => true)`);
    server.close();
    server.closeAllConnections();
    await app.open(address);
    await record(0.8);
    await app.waitForStatus(/Fertig/);
  });

  await check('runs from a file, without a server', async () => {
    await app.open(`file://${ROOT}/index.html`);
    await record(0.8);
    await app.waitForStatus(/Fertig/);
  });

  await check('fits a small dark phone', async () => {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await page.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
    await run(`document.querySelector('details').open = true`);
    assert.equal(await run(`document.documentElement.scrollWidth`), 320);
    await app.screenshot('small-dark');
  });

  await check('no script errors', () => {
    assert.deepEqual(page.events.filter(e => e.method === 'Runtime.exceptionThrown'), []);
  });
} finally {
  page.close();
  const exited = new Promise(resolve => chrome.once('exit', resolve));
  chrome.kill();
  await exited;
  server.close();
  server.closeAllConnections();
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}

// A connection the browser left half open must not keep the test running.
process.exit();
